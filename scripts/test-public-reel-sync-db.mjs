import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const url = readFileSync('supabase/.temp/pooler-url', 'utf8').trim();
const migration = process.argv.includes('--deployed') ? '' : ['20261203030000_public_reel_sync.sql','20261203031000_public_reel_empty_check.sql','20261203032000_public_reel_failure_cost.sql','20261203033000_public_reel_eligible_retry.sql'].map(file => readFileSync(`supabase/migrations/${file}`, 'utf8')).join('\n');
const sql = readFileSync(process.argv.includes('--credit') ? 'tests/shared-provider-credit.sql' : 'tests/public-reel-sync.sql', 'utf8');
const result = spawnSync('psql', [url, '-X', '-q', '-v', 'ON_ERROR_STOP=1'], {
  env: { ...process.env, PGPASSWORD: readFileSync('.data/private/songify-supabase-database-password', 'utf8').trim(), PGSSLMODE: 'require', PGCONNECT_TIMEOUT: '10' },
  input: `BEGIN;\nSET LOCAL statement_timeout='30s';\n${migration}\n${sql}\nROLLBACK;\n`, encoding: 'utf8', timeout: 90000,
});
console.log(result.stdout); console.error(result.stderr);
if (result.error) console.error(result.error.message);
process.exitCode = result.status || (result.error ? 1 : 0);
