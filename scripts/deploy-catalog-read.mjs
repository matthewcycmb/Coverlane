import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const version = process.argv.includes('--pages') ? '20261205163000' : '20261205160000';
const file = process.argv.includes('--pages') ? 'catalog_read_pages' : 'catalog_read_availability';
const migration = readFileSync(`supabase/migrations/${version}_${file}.sql`, 'utf8');
const args = [readFileSync('supabase/.temp/pooler-url','utf8').trim(), '-X', '-q', '-v', 'ON_ERROR_STOP=1'];
const options = { encoding: 'utf8', timeout: 60000, env: {
  ...process.env, PGPASSWORD: readFileSync('.data/private/songify-supabase-database-password','utf8').trim(),
  PGSSLMODE: 'require', PGCONNECT_TIMEOUT: '10',
} };
const existing = spawnSync('psql', [...args, '-tA', '-c', `select exists(select 1 from supabase_migrations.schema_migrations where version='${version}')`], options);
if (existing.status || existing.error) throw new Error(existing.stderr || existing.error?.message || 'Migration lookup failed');
if (existing.stdout.trim() === 't') console.log('Catalog read migration already installed.');
else {
  const result = spawnSync('psql', args, { ...options, input: `begin; set local statement_timeout='30s'; set local lock_timeout='2s';
${migration}
insert into supabase_migrations.schema_migrations(version) values('${version}'); commit;` });
  if (result.status || result.error) throw new Error(result.stderr || result.error?.message || 'Catalog migration failed');
  console.log('Fresh service-only catalog read installed. No creator or listener data changed.');
}
