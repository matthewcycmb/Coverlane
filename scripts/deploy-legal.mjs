import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const version = '20261207230000';
const migration = readFileSync(`supabase/migrations/${version}_legal_acknowledgments.sql`, 'utf8').replace(/^begin;\s*/i, '').replace(/\s*commit;\s*$/i, '');
const args = [readFileSync('supabase/.temp/pooler-url', 'utf8').trim(), '-X', '-q', '-v', 'ON_ERROR_STOP=1'];
const options = { encoding: 'utf8', timeout: 60000, env: {
  ...process.env, PGPASSWORD: readFileSync('.data/private/songify-supabase-database-password', 'utf8').trim(),
  PGSSLMODE: 'require', PGCONNECT_TIMEOUT: '10',
} };
function sql(input) {
  const result = spawnSync('psql', [...args, '-tA'], { ...options, input });
  if (result.status || result.error) throw new Error(result.stderr || result.error?.message || 'Legal migration failed');
  return result.stdout.trim();
}
const existing = sql(`select exists(select 1 from supabase_migrations.schema_migrations where version='${version}');`);
if (existing !== 't') {
  sql(`begin; set local statement_timeout='15s'; set local lock_timeout='3s';
${migration}
insert into supabase_migrations.schema_migrations(version) values('${version}'); commit;`);
}
const check = JSON.parse(sql(`select json_build_object(
  'version', '${version}',
  'rls', (select relrowsecurity from pg_class where oid='public.cl_legal_acceptances'::regclass),
  'currentTermsSupported', position('2026-12-07' in pg_get_functiondef('public.cl_complete_onboarding(jsonb)'::regprocedure)) > 0,
  'oldTermsSupported', position('2026-11-30' in pg_get_functiondef('public.cl_complete_onboarding(jsonb)'::regprocedure)) > 0,
  'accountTrigger', exists(select 1 from pg_trigger where tgname='cl_account_terms_recorded'),
  'onboardingTrigger', exists(select 1 from pg_trigger where tgname='cl_onboarding_terms_recorded'),
  'clientCanInsert', has_table_privilege('authenticated','public.cl_legal_acceptances','INSERT')
);`));
if (!check.rls || !check.currentTermsSupported || !check.oldTermsSupported || !check.accountTrigger || !check.onboardingTrigger || check.clientCanInsert) throw new Error('Legal migration readback failed');
mkdirSync('.data/logo-release-dec7', { recursive: true });
writeFileSync('.data/logo-release-dec7/legal-deployment.json', JSON.stringify({ ...check, at: new Date().toISOString(), alreadyInstalled: existing === 't' }, null, 2));
console.log('Legal migration verified: current and old app terms supported; private receipts and both acknowledgment triggers installed.');
