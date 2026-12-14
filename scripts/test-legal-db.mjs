// Temporary schema and fixtures are always rolled back; never a deployment.
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const migration = readFileSync('supabase/migrations/20261207230000_legal_acknowledgments.sql', 'utf8').replace(/^begin;\s*/i, '').replace(/\s*commit;\s*$/i, '');
const checks = readFileSync('tests/legal-acknowledgments.sql', 'utf8');
const deployed = process.argv.includes('--deployed');
const sql = `BEGIN;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='15s';
insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values
('71200000-0000-4000-8000-000000000004','legal-existing@example.invalid',now(),'${deployed ? '{}' : '{"terms_version":"2026-11-30"}'}');
${deployed ? '' : migration}
${checks}
ROLLBACK;`;
const result = spawnSync('psql', [readFileSync('supabase/.temp/pooler-url', 'utf8').trim(), '-X', '-q', '-v', 'ON_ERROR_STOP=1'], {
  env: { ...process.env, PGPASSWORD: readFileSync('.data/private/songify-supabase-database-password', 'utf8').trim(), PGSSLMODE: 'require', PGCONNECT_TIMEOUT: '10' },
  input: sql, encoding: 'utf8', timeout: 60000,
});
if (result.status !== 0) throw new Error(result.stderr || 'Legal database checks failed; connection closed and transaction rolled back.');
console.log(`PASS: ${deployed ? 'deployed legal receipts' : 'legal receipts and no backfill'}, version validation (including null), old-client compatibility, account isolation, immutable timestamps, and deletion. All test changes rolled back.`);
