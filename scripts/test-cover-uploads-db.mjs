import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const migration = readFileSync('supabase/migrations/20261208170000_creator_cover_uploads.sql','utf8');
const limits = readFileSync('supabase/migrations/20261208173000_cover_upload_storage_limit.sql','utf8');
const privileges = readFileSync('supabase/migrations/20261208180000_cover_upload_rpc_privileges.sql','utf8');
const cleanup = readFileSync('supabase/migrations/20261208183000_cover_upload_cleanup.sql','utf8');
const checks = readFileSync('tests/creator-cover-uploads.sql','utf8');
const r = spawnSync('psql',[readFileSync('supabase/.temp/pooler-url','utf8').trim(),'-X','-q','-v','ON_ERROR_STOP=1'],{
  env:{...process.env,PGPASSWORD:readFileSync('.data/private/songify-supabase-database-password','utf8').trim(),PGSSLMODE:'require',PGCONNECT_TIMEOUT:'10'},
  input:`begin; set local statement_timeout='30s'; set local lock_timeout='3s';\n${process.argv.includes('--deployed')?(process.argv.includes('--cleanup')?cleanup:process.argv.includes('--privileges')?privileges:''):migration+'\n'+limits+'\n'+privileges+'\n'+cleanup}\n${checks}\nrollback;`,encoding:'utf8',timeout:90000,
});
if(r.status) throw new Error(r.stderr || 'Upload database checks failed.');
console.log('PASS: creator upload migration, authorization, immutable staging, transfer verification, leases, atomic/idempotent publication, media eligibility, import preservation, notification isolation and revocation. All QA rows rolled back.');
