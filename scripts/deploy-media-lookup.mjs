import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const version = '20261205050000';
const migration = readFileSync(`supabase/migrations/${version}_index_media_references.sql`, 'utf8');
const args = [readFileSync('supabase/.temp/pooler-url', 'utf8').trim(), '-X', '-q', '-v', 'ON_ERROR_STOP=1'];
const options = { encoding: 'utf8', timeout: 60000, env: { ...process.env, PGPASSWORD: readFileSync('.data/private/songify-supabase-database-password', 'utf8').trim(), PGSSLMODE: 'require', PGCONNECT_TIMEOUT: '10' } };
const existing = spawnSync('psql', [...args, '-tA', '-c', `select exists(select 1 from supabase_migrations.schema_migrations where version='${version}')`], options);
if (existing.status) throw new Error(existing.stderr || 'Migration lookup failed');
if (existing.stdout.trim() === 't') console.log('Media lookup migration is already installed.');
else {
 const result = spawnSync('psql', args, { ...options, input: `begin; set local statement_timeout='30s'; set local lock_timeout='2s';\n${migration}\ninsert into supabase_migrations.schema_migrations(version) values('${version}'); commit;` });
 if (result.status) throw new Error(result.stderr || 'Migration failed');
 console.log('Indexed media lookup installed; publication and ownership checks preserved.');
}
