// Transactional migration + authorization checks. All QA rows roll back.
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const migration=['20261203080000_web_creator_access','20261203081000_web_creator_revocation'].map(n=>readFileSync(`supabase/migrations/${n}.sql`,'utf8')).join('\n');
const sql=`BEGIN;
SET LOCAL statement_timeout='30s';
${process.argv.includes('--deployed')?'':migration}
insert into auth.users(id,email,email_confirmed_at) values
('10000000-1111-4111-8111-000000000001','creator-db-admin@example.invalid',now()),
('10000000-1111-4111-8111-000000000002','creator-db-owner@example.invalid',now()),
('10000000-1111-4111-8111-000000000003','creator-db-other@example.invalid',now()),
('10000000-1111-4111-8111-000000000004','creator-db-unverified@example.invalid',null);
insert into cl_creator_admins(user_id) values('10000000-1111-4111-8111-000000000001');
insert into sf_creators(username,data) values
('qa_web_access_a','{"username":"qa_web_access_a","reviewOnly":true,"tracks":[{"id":"song","title":"Original","likeCount":2000,"duration":30,"publication":{"status":"published"}}]}'),
('qa_web_access_b','{"username":"qa_web_access_b","reviewOnly":true,"tracks":[]}');
SET LOCAL ROLE service_role;
do $$ declare result jsonb; begin
  result=cl_web_creator_access('10000000-1111-4111-8111-000000000001','me');
  if result->>'isAdmin'<>'true' then raise exception 'Service role cannot resolve verified administrator'; end if;
end $$;
RESET ROLE;
do $$ declare admin uuid='10000000-1111-4111-8111-000000000001'; owner uuid='10000000-1111-4111-8111-000000000002'; other uuid='10000000-1111-4111-8111-000000000003'; v jsonb;
begin
  perform cl_web_creator_access(admin,'grant','qa_web_access_a','{"email":"CREATOR-DB-OWNER@example.invalid"}');
  perform cl_web_creator_access(owner,'profile','qa_web_access_a','{"name":"Edited","biography":"Line one\\nLine two"}');
  perform cl_web_creator_access(owner,'track-details','qa_web_access_a','{"trackId":"song","title":"Renamed"}');
  perform sf_api('import','qa_web_access_a','{"username":"qa_web_access_a","reviewOnly":true,"trackEdits":{},"tracks":[{"id":"song","title":"Reimported","likeCount":3000,"duration":30,"publication":{"status":"published"}}]}');
  select data into v from sf_creators where username='qa_web_access_a';
  if v->'trackEdits'->'song'->>'title'<>'Renamed' or v->'overrides'->>'name'<>'Edited' then raise exception 'Sync overwrote owner edits'; end if;
  begin perform cl_web_creator_access(other,'profile','qa_web_access_a','{"name":"Stolen"}'); raise exception 'Cross-user edit allowed'; exception when insufficient_privilege then null; end;
  begin perform cl_web_creator_access(owner,'catalog','qa_web_access_b'); raise exception 'Cross-creator read allowed'; exception when insufficient_privilege then null; end;
  begin perform cl_web_creator_access(owner,'grant','qa_web_access_b','{"email":"creator-db-owner@example.invalid"}'); raise exception 'Self grant allowed'; exception when insufficient_privilege then null; end;
  begin perform cl_web_creator_access(owner,'import','qa_web_access_a','{}'); raise exception 'Import allowed'; exception when insufficient_privilege then null; end;
  perform cl_web_creator_access(admin,'grant','qa_web_access_b','{"email":"creator-db-owner@example.invalid"}');
  v=cl_web_creator_access(owner,'me'); if jsonb_array_length(v->'creators')<>2 then raise exception 'Multiple grants failed'; end if;
  perform cl_web_creator_access(admin,'grant','qa_web_access_a','{"email":"creator-db-unverified@example.invalid"}');
  begin perform cl_web_creator_access('10000000-1111-4111-8111-000000000004','me'); raise exception 'Unverified grant claimed'; exception when insufficient_privilege then null; end;
  update auth.users set email_confirmed_at=now() where id='10000000-1111-4111-8111-000000000004';
  v=cl_web_creator_access('10000000-1111-4111-8111-000000000004','me'); if jsonb_array_length(v->'creators')<>1 then raise exception 'Verified pending grant not claimed'; end if;
  perform cl_web_creator_access(admin,'revoke','qa_web_access_a','{"email":"creator-db-owner@example.invalid"}');
  begin perform cl_web_creator_access(owner,'profile','qa_web_access_a','{"name":"Revoked edit"}'); raise exception 'Revocation failed'; exception when insufficient_privilege then null; end;
  perform cl_creator_access('revoke',jsonb_build_object('username','qa_web_access_b'));
  begin perform cl_web_creator_access(owner,'catalog','qa_web_access_b'); raise exception 'Operator revoke left web access active'; exception when insufficient_privilege then null; end;
  delete from auth.users where id='10000000-1111-4111-8111-000000000004';
  insert into auth.users(id,email,email_confirmed_at) values('10000000-1111-4111-8111-000000000005','creator-db-unverified@example.invalid',now());
  v=cl_web_creator_access('10000000-1111-4111-8111-000000000005','me'); if jsonb_array_length(v->'creators')<>0 then raise exception 'Replacement account inherited ownership'; end if;
end $$;
SET LOCAL ROLE authenticated;
do $$ begin
  begin perform * from cl_creator_grants; raise exception 'Grant table exposed'; exception when insufficient_privilege then null; end;
  begin perform cl_web_creator_access('10000000-1111-4111-8111-000000000001','grant','qa_web_access_a','{"email":"intruder@gmail.com"}'); raise exception 'RPC directly callable by listeners'; exception when insufficient_privilege then null; end;
end $$;
RESET ROLE;
ROLLBACK;`;
const r=spawnSync('psql',[readFileSync('supabase/.temp/pooler-url','utf8').trim(),'-X','-q','-v','ON_ERROR_STOP=1'],{env:{...process.env,PGPASSWORD:readFileSync('.data/private/songify-supabase-database-password','utf8').trim(),PGSSLMODE:'require',PGCONNECT_TIMEOUT:'10'},input:sql,encoding:'utf8',timeout:90000});
if(r.status)throw new Error(r.stderr||'Database checks failed');console.log('PASS: migration, verified email grants, multi-creator access, isolation, revocation, sync preservation, account deletion and direct RPC denial. All QA rows rolled back.');
