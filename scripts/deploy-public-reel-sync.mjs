// Deploy only the private worker and its narrow sync gateway. Never include .data,
// app source, credentials, or the service-role key in an Actor source bundle.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
const privateDir = '.data/private';
const stateFile = `${privateDir}/coverlane-sync-deployment.json`;
const state = existsSync(stateFile) ? JSON.parse(readFileSync(stateFile)) : {};
const token = readFileSync(`${privateDir}/coverlane-apify-token`, 'utf8').trim();
const project = 'ouofneypzbgrshoeaofx';
const syncUrl = `https://${project}.supabase.co/functions/v1/creator-sync`;
const workerTokenFile = `${privateDir}/coverlane-sync-worker-token`;
if (!existsSync(workerTokenFile)) writeFileSync(workerTokenFile, randomBytes(32).toString('hex'), { mode: 0o600 });
const workerToken = readFileSync(workerTokenFile, 'utf8').trim();
async function api(route, method = 'GET', body) {
  const response = await fetch(`https://api.apify.com/v2/${route}`, { method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(60000) });
  const result = await response.json();
  if (!response.ok) throw new Error(`Apify ${response.status}: ${result.error?.message || 'request failed'}`);
  return result.data;
}
function save() { writeFileSync(stateFile, JSON.stringify(state, null, 2), { mode: 0o600 }); }
function cli(args) {
  const result = spawnSync('supabase', args, { stdio: 'inherit', timeout: 180000 });
  if (result.status !== 0) throw new Error('Supabase deployment failed');
}
const mode = process.argv[2];
if (mode === 'database') {
  const version = process.argv[3] || '20261203030000';
  const migrations = { '20261203030000': 'public_reel_sync', '20261203031000': 'public_reel_empty_check', '20261203032000': 'public_reel_failure_cost', '20261203033000': 'public_reel_eligible_retry', '20261203072000': 'shared_provider_credit' };
  if (!migrations[version]) throw new Error('Unsupported sync migration');
  const sql = readFileSync(`supabase/migrations/${version}_${migrations[version]}.sql`, 'utf8');
  const result = spawnSync('psql', [readFileSync('supabase/.temp/pooler-url','utf8').trim(), '-X', '-q', '-v', 'ON_ERROR_STOP=1'], {
    env: { ...process.env, PGPASSWORD: readFileSync(`${privateDir}/songify-supabase-database-password`,'utf8').trim(), PGSSLMODE: 'require', PGCONNECT_TIMEOUT: '10' },
    encoding: 'utf8', timeout: 90000,
    input: `BEGIN;\nSET LOCAL statement_timeout='30s';\n${sql}\nINSERT INTO supabase_migrations.schema_migrations(version) VALUES ('${version}');\nCOMMIT;`,
  });
  console.log(result.stdout); console.error(result.stderr);
  if (result.status !== 0) throw new Error('Database migration failed');
  console.log('Sync schema migration deployed; schedule settings unchanged.');
} else if (mode === 'gateway') {
  const secrets = `${privateDir}/coverlane-sync.env`;
  writeFileSync(secrets, `COVERLANE_SYNC_WORKER_TOKEN=${workerToken}\n`, { mode: 0o600 });
  cli(['secrets', 'set', '--env-file', secrets, '--project-ref', project]);
  cli(['functions', 'deploy', 'creator-sync', '--project-ref', project, '--use-api']);
} else if (mode === 'worker') {
  const files = ['cloud/reel-sync/main.mjs', 'server/cloud-sync-worker.mjs', 'server/public-reel-provider.mjs', 'server/domain.mjs', 'server/media.mjs', 'server/colors.mjs', 'supabase/functions/_shared/catalog.mjs'];
  const sourceFiles = [{ name: 'Dockerfile', format: 'TEXT', content: readFileSync('cloud/reel-sync/Dockerfile','utf8') }, ...files.map(name => ({ name, format: 'TEXT', content: readFileSync(name,'utf8') }))];
  const version = { versionNumber: '0.0', sourceType: 'SOURCE_FILES', sourceFiles, buildTag: 'latest', applyEnvVarsToBuild: false,
    envVars: [{ name: 'COVERLANE_SYNC_URL', value: syncUrl, isSecret: false }, { name: 'COVERLANE_SYNC_WORKER_TOKEN', value: workerToken, isSecret: true }] };
  if (!state.actorId) {
    const actor = await api('acts', 'POST', { name: 'coverlane-public-reel-sync', title: 'Coverlane automatic public Reel sync', isPublic: false, actorPermissionLevel: 'FULL_PERMISSIONS', versions: [version], defaultRunOptions: { build: 'latest', timeoutSecs: 3600, memoryMbytes: 512, restartOnError: false } });
    state.actorId = actor.id; save();
  } else await api(`acts/${state.actorId}/versions/0.0`, 'PUT', version);
  const build = await api(`acts/${state.actorId}/builds?version=0.0&tag=latest`, 'POST');
  state.buildId = build.id; save(); console.log(JSON.stringify({ actorId: state.actorId, buildId: build.id, status: build.status }));
} else if (mode === 'status') {
  if (state.buildId) { const build = await api(`actor-builds/${state.buildId}`); console.log(JSON.stringify({ buildId: build.id, status: build.status, statusMessage: build.statusMessage })); }
  if (state.runId) { const run = await api(`actor-runs/${state.runId}`); console.log(JSON.stringify({ runId: run.id, status: run.status, cost: run.usageTotalUsd, datasetId: run.defaultDatasetId, storeId: run.defaultKeyValueStoreId })); }
  if (state.scheduleId) { const schedule = await api(`schedules/${state.scheduleId}`); console.log(JSON.stringify({ scheduleId: schedule.id, enabled: schedule.isEnabled, nextRunAt: schedule.nextRunAt })); }
} else if (mode === 'run') {
  const username = process.argv[3];
  if (username && !/^[a-z0-9_][a-z0-9_.]{0,29}$/.test(username)) throw new Error('Invalid creator');
  const run = await api(`acts/${state.actorId}/runs?timeout=3600&memory=512&maxTotalChargeUsd=0.10`, 'POST', username ? { username, maxCreators: 1 } : { maxCreators: 22 });
  state.runId = run.id; save(); console.log(JSON.stringify({ runId: run.id, status: run.status }));
} else if (mode === 'schedule') {
  // Drain due work hourly. A six-hour cron plus six hours after scan completion
  // would miss the next slot and unintentionally double discovery to twelve hours.
  const schedule = { name: 'coverlane-public-reel-sync', title: 'Coverlane automatic public Reel sync', isEnabled: true, isExclusive: true, cronExpression: '17 * * * *', timezone: 'UTC', notifications: { email: false },
    actions: [{ type: 'RUN_ACTOR', actorId: state.actorId, runInput: { body: JSON.stringify({ maxCreators: 22 }), contentType: 'application/json' }, runOptions: { build: 'latest', timeoutSecs: 3600, memoryMbytes: 512, maxTotalChargeUsd: 0.10, restartOnError: false } }] };
  const result = await api(state.scheduleId ? `schedules/${state.scheduleId}` : 'schedules', state.scheduleId ? 'PUT' : 'POST', schedule);
  state.scheduleId = result.id; state.scheduleEnabled = result.isEnabled; save();
  if (result.isEnabled) writeFileSync(`${privateDir}/cloud-reel-sync.enabled`, state.actorId + '\n', { mode: 0o600 });
  console.log(JSON.stringify({ scheduleId: result.id, enabled: result.isEnabled, nextRunAt: result.nextRunAt }));
} else throw new Error('Use database, gateway, worker, status, run [username], or schedule.');
