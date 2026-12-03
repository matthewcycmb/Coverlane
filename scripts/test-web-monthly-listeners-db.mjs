// Exercises the deployed database under its actual API role; QA rows roll back.
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
const migration=readFileSync('supabase/migrations/20261203090000_live_monthly_listeners.sql','utf8');
const sql=`BEGIN;
SET LOCAL statement_timeout='30s';
${process.argv.includes('--deployed')?'':migration}
insert into sf_creators(username,data) select name,jsonb_build_object('username',name,'tracks',jsonb_build_array(
 jsonb_build_object('id','song','audio','qa-song.m4a','duration',30,'likeCount',2000,'publication',jsonb_build_object('status','published')),
 jsonb_build_object('id','hidden','audio','qa-song.m4a','duration',30,'likeCount',2000,'publication',jsonb_build_object('status','hidden'))))
 from unnest(array['qa_monthly_a','qa_monthly_b','qa_monthly_private']) name;
update sf_creators set data=data||'{"reviewOnly":true}'::jsonb where username='qa_monthly_private';
SET LOCAL ROLE service_role;
do $$ declare v jsonb; guest text=repeat('a',64); account text=repeat('b',64); other text=repeat('c',64); begin
 v=cl_web_listener_count('qa_monthly_a'); if (v->>'monthlyListeners')::int<>0 then raise exception 'Profile view counted'; end if;
 v=cl_record_web_listener('qa_monthly_a','song',guest); if (v->>'monthlyListeners')::int<>1 then raise exception 'Guest not counted'; end if;
 v=cl_record_web_listener('qa_monthly_a','song',guest); if (v->>'monthlyListeners')::int<>1 then raise exception 'Repeat inflated'; end if;
 perform cl_record_web_listener('qa_monthly_b','song',guest);
 -- Existing native/account listener plus guest becomes one, across creators.
 insert into sf_listeners values('qa_monthly_a',account,now());
 v=cl_record_web_listener('qa_monthly_a','song',guest,account); if (v->>'monthlyListeners')::int<>1 then raise exception 'Signup double-counted'; end if;
 if exists(select 1 from sf_listeners where listener_hash=guest) then raise exception 'Guest rows not merged'; end if;
 if not exists(select 1 from sf_listeners where username='qa_monthly_b' and listener_hash=account) then raise exception 'Other creator lost during merge'; end if;
 v=cl_record_web_listener('qa_monthly_a','song',guest); if (v->>'monthlyListeners')::int<>1 then raise exception 'Signout double-counted'; end if;
 v=cl_record_web_listener('qa_monthly_a','song',repeat('d',64),account); if (v->>'monthlyListeners')::int<>1 then raise exception 'Same account another browser duplicated'; end if;
 v=cl_record_web_listener('qa_monthly_a','song',guest,other); if (v->>'monthlyListeners')::int<>2 then raise exception 'Shared browser erased another account'; end if;
 v=cl_record_web_listener('qa_monthly_a','song',repeat('e',64)); if (v->>'monthlyListeners')::int<>3 then raise exception 'New visitor missing'; end if;
 update sf_listeners set played_at=now()-interval '31 days' where username='qa_monthly_a' and listener_hash=repeat('e',64);
 v=cl_web_listener_count('qa_monthly_a'); if (v->>'monthlyListeners')::int<>2 then raise exception 'Expired listen counted'; end if;
 v=cl_record_web_listener('qa_monthly_a','song',repeat('e',64)); if (v->>'monthlyListeners')::int<>3 then raise exception 'Returning visitor not renewed'; end if;
 if cl_record_web_listener('qa_monthly_a','hidden',guest) is not null then raise exception 'Hidden song counted'; end if;
 if cl_record_web_listener('qa_monthly_private','song',guest) is not null or cl_web_listener_count('qa_monthly_private') is not null then raise exception 'Private creator exposed'; end if;
 if cl_web_listener_count('qa_monthly_missing') is not null then raise exception 'Missing creator exposed'; end if;
 update sf_creators set deleting=true where username='qa_monthly_b';
 if cl_record_web_listener('qa_monthly_b','song',guest) is not null then raise exception 'Deleting creator counted'; end if;
end $$;
RESET ROLE;
SET LOCAL ROLE authenticated;
do $$ begin
 begin perform cl_record_web_listener('qa_monthly_a','song',repeat('a',64)); raise exception 'Counter writable directly'; exception when insufficient_privilege then null; end;
 begin perform * from cl_web_listener_aliases; raise exception 'Identities exposed'; exception when insufficient_privilege then null; end;
end $$;
RESET ROLE;
SET LOCAL ROLE anon;
do $$ begin
 begin perform cl_web_listener_count('qa_monthly_a'); raise exception 'Service RPC exposed'; exception when insufficient_privilege then null; end;
 begin perform * from sf_listeners; raise exception 'Listeners exposed'; exception when insufficient_privilege then null; end;
end $$;
RESET ROLE;
ROLLBACK;`;
const result=spawnSync('psql',[readFileSync('supabase/.temp/pooler-url','utf8').trim(),'-X','-q','-v','ON_ERROR_STOP=1'],{input:sql,encoding:'utf8',timeout:90000,env:{...process.env,PGPASSWORD:readFileSync('.data/private/songify-supabase-database-password','utf8').trim(),PGSSLMODE:'require',PGCONNECT_TIMEOUT:'10'}});
if(result.status)throw Error(result.stderr||'Database check failed');
console.log('PASS: actual service role, guest/account deduplication, signup merge, shared browsers, native identity compatibility, 30-day expiry/renewal, public-track policy and direct database access denial. All QA rows rolled back.');
