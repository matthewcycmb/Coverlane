import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const privateDir = '.data/private';
const project = 'ouofneypzbgrshoeaofx';
const endpoint = `https://${project}.supabase.co/functions/v1/follower-refresh`;
const version = '20261203070000';
const migration = readFileSync(`supabase/migrations/${version}_daily_follower_refresh.sql`, 'utf8');
const allowanceVersion = '20261203071000';
const allowanceMigration = readFileSync(`supabase/migrations/${allowanceVersion}_follower_credit_allowance.sql`, 'utf8');
const workerToken = () => readFileSync(`${privateDir}/coverlane-sync-worker-token`, 'utf8').trim();
function sql(query, { secrets = false } = {}) {
  const result = spawnSync('psql', [readFileSync('supabase/.temp/pooler-url', 'utf8').trim(), '-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1'], {
    env: { ...process.env, PGPASSWORD: readFileSync(`${privateDir}/songify-supabase-database-password`, 'utf8').trim(), PGSSLMODE: 'require', PGCONNECT_TIMEOUT: '10' },
    input: query, encoding: 'utf8', timeout: 60000, maxBuffer: 2 * 1024 * 1024,
  });
  if (result.status !== 0 || result.error) throw new Error(secrets ? 'Follower schedule credential setup failed; no secrets printed.' : (result.stderr || 'Database command failed'));
  return result.stdout.trim();
}
function cli(args) {
  const result = spawnSync('supabase', args, { stdio: 'inherit', timeout: 180000 });
  if (result.status !== 0 || result.error) throw new Error('Follower Edge Function deployment failed');
}
const quote = value => "'" + value.replaceAll("'", "''") + "'";
const installed = () => sql("select to_regprocedure('public.cl_follower_api(text,jsonb)') is not null;") === 't';
const allowanceInstalled = () => sql("select to_regprocedure('public.cl_follower_credit_allowance()') is not null;") === 't';
const mode = process.argv[2] || 'status';

if (mode === 'test-db') {
  console.log(sql(`BEGIN; SET LOCAL statement_timeout='20s';\n${installed() ? '' : migration}\n${allowanceInstalled() ? '' : allowanceMigration}\n${readFileSync('tests/follower-refresh.sql', 'utf8')}\nROLLBACK;`));
} else if (mode === 'credit') {
  // Operator command: use only after Matthew explicitly authorizes this amount.
  const amount = Number(process.argv[3]);
  if (!Number.isFinite(amount) || amount <= 0 || amount > 5) throw new Error('Specify an explicitly approved top-up amount between $0 and $5.');
  const token = readFileSync(`${privateDir}/coverlane-apify-token`, 'utf8').trim();
  const response = await fetch('https://api.apify.com/v2/users/me/limits', { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw new Error('Cannot verify provider credit limits');
  const { data } = await response.json();
  const limit = data?.limits?.maxMonthlyUsageUsd;
  const used = data?.current?.monthlyUsageUsd;
  const expiry = Date.parse(data?.monthlyUsageCycle?.endAt);
  if (!Number.isFinite(limit) || !Number.isFinite(used) || used < 0 || limit < 5 + amount
    || !Number.isFinite(expiry) || expiry <= Date.now()) throw new Error('Provider has not confirmed the additional allowance for this cycle.');
  if (!installed()) throw new Error('Deploy the follower refresh first.');
  if (!allowanceInstalled()) sql(`BEGIN; SET LOCAL statement_timeout='30s';\n${allowanceMigration}\nINSERT INTO supabase_migrations.schema_migrations(version) VALUES ('${allowanceVersion}'); COMMIT;`);
  const expiresAt = new Date(expiry).toISOString();
  sql(`BEGIN;
    update cl_follower_refresh set additional_credit_usd=${amount},additional_credit_expires_at=${quote(expiresAt)},
      additional_credit_authorized_at=now(),next_attempt_at=now(),
      status=case when job is null then 'ready' else status end,last_error=null
    where id;
    insert into cl_sync_events(kind,detail) values('followers-credit-authorized',jsonb_build_object(
      'additionalCreditUsd',${amount},'expiresAt',${quote(expiresAt)},'providerLimitUsd',${limit},'providerUsedUsd',${used}));
    COMMIT;`);
  const evidence = { approvedAt: new Date().toISOString(), additionalCreditUsd: amount, expiresAt, providerLimitUsd: limit, providerUsedUsd: used, effectiveFollowerCeilingUsd: 4.5 + amount };
  writeFileSync('.data/follower-refresh/credit-authorization.json', JSON.stringify(evidence, null, 2));
  console.log(JSON.stringify(evidence, null, 2));
} else if (mode === 'deploy') {
  if (!installed()) {
    sql(`BEGIN; SET LOCAL statement_timeout='30s';\n${migration}\nINSERT INTO supabase_migrations.schema_migrations(version) VALUES ('${version}'); COMMIT;`);
    console.log('Follower refresh schema deployed.');
  }
  mkdirSync(privateDir, { recursive: true });
  const secretsFile = `${privateDir}/coverlane-followers.env`;
  writeFileSync(secretsFile, `COVERLANE_SYNC_WORKER_TOKEN=${workerToken()}\nCOVERLANE_FOLLOWER_APIFY_TOKEN=${readFileSync(`${privateDir}/coverlane-apify-token`, 'utf8').trim()}\n`, { mode: 0o600 });
  cli(['secrets', 'set', '--env-file', secretsFile, '--project-ref', project]);
  cli(['functions', 'deploy', 'follower-refresh', '--project-ref', project, '--use-api']);
  console.log('Authenticated follower refresh function deployed.');
} else if (mode === 'schedule') {
  if (!installed()) throw new Error('Deploy the follower refresh schema first.');
  sql(`BEGIN;
    create extension if not exists pg_net with schema extensions;
    revoke all on net.http_request_queue,net._http_response from public,anon,authenticated;
    do $body$ declare secret_id uuid; begin
      select id into secret_id from vault.secrets where name='coverlane_follower_worker_token';
      if secret_id is null then perform vault.create_secret(${quote(workerToken())},'coverlane_follower_worker_token');
      else perform vault.update_secret(secret_id,${quote(workerToken())}); end if;
    end $body$;
    create or replace function public.cl_invoke_follower_refresh() returns bigint
    language plpgsql security definer set search_path=public,pg_temp as $body$
    declare request_id bigint; begin
      if exists(select 1 from cl_follower_refresh where id and enabled and next_attempt_at<=now()
        and (lease_until is null or lease_until<=now())) then
        select net.http_post(url:=${quote(endpoint)},
          headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||
            (select decrypted_secret from vault.decrypted_secrets where name='coverlane_follower_worker_token')),
          body:='{"action":"tick"}'::jsonb,timeout_milliseconds:=120000) into request_id;
      end if;
      return request_id;
    end $body$;
    revoke all on function public.cl_invoke_follower_refresh() from public,anon,authenticated;
    grant execute on function public.cl_invoke_follower_refresh() to service_role;
    select cron.schedule('coverlane-follower-refresh','*/5 * * * *','select public.cl_invoke_follower_refresh();');
    update cl_follower_refresh set enabled=true where id;
    COMMIT;`, { secrets: true });
  console.log('Cloud scheduler active: checks due work every five minutes; each successful creator refresh is due again after 24 hours. Existing budget limits retained.');
} else if (['status', 'check'].includes(mode)) {
  const response = await fetch(endpoint, { method: 'POST', headers: { Authorization: `Bearer ${workerToken()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: mode === 'status' ? 'health' : 'tick' }), signal: AbortSignal.timeout(120000) });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Follower refresh request failed');
  if (mode === 'check') console.log(JSON.stringify(data, null, 2));
  else {
    console.log(`Daily followers: ${data.enabled ? 'enabled' : 'disabled'}; status: ${data.status}; ${data.eligibleCreators} eligible creators.`);
    console.log(`Interval: ${data.interval_hours} hours. Next worker check: ${data.next_attempt_at}. Free-credit guard: $${data.free_credit_ceiling}.`);
    if (data.additional_credit_usd > 0) console.log(`One-time approved credit: $${data.additional_credit_usd}, expires ${data.additional_credit_expires_at}.`);
    if (data.last_error) console.log(data.last_error);
    if (data.job) console.log(JSON.stringify({ phase: data.job.phase, runId: data.job.runId, reservation: data.job.reservation }));
    if (data.last_result) console.log(data.last_result);
    console.table(data.sources.map(s => ({ creator: s.username, followers: s.followers, lastSuccess: s.last_success_at || 'not checked yet', nextCheck: s.next_check_at, error: s.last_error || '' })));
  }
} else throw new Error('Use test-db, deploy, schedule, status, check, or credit <approved-amount>.');
