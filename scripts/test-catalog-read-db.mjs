// Exercise the real catalog RPC against live-sized data inside a rolled-back
// transaction. QA profiles and function changes never become externally visible.
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const deployed = process.argv.includes('--deployed');
const migration = readFileSync('supabase/migrations/20261205163000_catalog_read_pages.sql', 'utf8');
const sql = `begin;
set local statement_timeout='30s'; set local lock_timeout='2s';
insert into public.sf_creators(username,data) values ('qa_catalog_availability','{
 "username":"qa_catalog_availability","reviewOnly":true,"name":"Original",
 "overrides":{"name":"Edited"},"trackEdits":{"one":{"title":"Edited title"}},
 "creatorPlaylists":[{"id":"ordered","trackIds":["two","one"]}],
 "tracks":[{"id":"one","publication":{"status":"published"}},
 {"id":"two","publication":{"status":"hidden"}}]}');
insert into public.sf_listeners(username,listener_hash,played_at) values
 ('qa_catalog_availability','qa-current',now()),
 ('qa_catalog_availability','qa-recent',now()-interval '29 days'),
 ('qa_catalog_availability','qa-expired',now()-interval '31 days');
create temporary table expected_catalog as
 select username,public.sf_api('catalog',username)->0 profile from public.sf_creators;
${deployed ? '' : migration}
create temporary table actual_catalog(username text primary key, profile jsonb);
do $$ declare page json; row json; cursor text; pages int=0; begin
 loop
  page=public.sf_catalog_page(null,cursor);
  pages=pages+1;
  if pages>100 or json_array_length(page)>20 then raise exception 'Unbounded catalog page'; end if;
  for row in select value from json_array_elements(page) loop
   cursor=row->>'cursor';
   insert into actual_catalog values(cursor,(row->'profile')::jsonb);
  end loop;
  exit when json_array_length(page)<20;
 end loop;
end $$;
do $$ begin
 if exists(select 1 from expected_catalog e full join actual_catalog a using(username)
   where e.profile is distinct from a.profile) then raise exception 'Catalog profiles changed'; end if;
 if public.sf_catalog_page('qa_no_such_creator')::jsonb<>'[]'::jsonb then raise exception 'Missing creator changed'; end if;
 if (public.sf_catalog_page('qa_catalog_availability')->0->'profile'->>'monthlyListeners')::int<>2 then raise exception 'Monthly window changed'; end if;
 if public.sf_catalog_page('qa_catalog_availability','qa_catalog_availability')::jsonb<>'[]'::jsonb then raise exception 'Cursor duplicated creator'; end if;
 update public.sf_creators set data=jsonb_set(data,'{name}','"Changed now"'),deleting=true
  where username='qa_catalog_availability';
 if public.sf_catalog_page('qa_catalog_availability')->0->'profile'->>'deleting'<>'true'
  or public.sf_catalog_page('qa_catalog_availability')->0->'profile'->>'name'<>'Changed now' then raise exception 'Stale profile'; end if;
 delete from public.sf_listeners where username='qa_catalog_availability' and listener_hash='qa-current';
 if (public.sf_catalog_page('qa_catalog_availability')->0->'profile'->>'monthlyListeners')::int<>1 then raise exception 'Stale listener count'; end if;
 delete from public.sf_creators where username='qa_catalog_availability';
 if public.sf_catalog_page('qa_catalog_availability')::jsonb<>'[]'::jsonb then raise exception 'Stale deletion'; end if;
 if (select prorettype from pg_proc where oid='public.sf_catalog_page(text,text)'::regprocedure)<>'json'::regtype then raise exception 'Catalog must not rebuild JSONB'; end if;
 if has_function_privilege('anon','public.sf_catalog_page(text,text)','execute')
  or has_function_privilege('authenticated','public.sf_catalog_page(text,text)','execute') then raise exception 'Private RPC exposed'; end if;
end $$;
set local role service_role;
select json_array_length(public.sf_catalog_page('qa_no_such_creator')) service_empty_catalog;
reset role;
select count(*) matching_profiles from expected_catalog;
explain(analyze,buffers) select public.sf_catalog_page();
rollback;`;
const result = spawnSync('psql', [readFileSync('supabase/.temp/pooler-url','utf8').trim(), '-X', '-q', '-v', 'ON_ERROR_STOP=1'], {
  input: sql, encoding: 'utf8', timeout: 120000,
  env: { ...process.env, PGPASSWORD: readFileSync('.data/private/songify-supabase-database-password','utf8').trim(), PGSSLMODE: 'require', PGCONNECT_TIMEOUT: '10' },
});
if (result.status || result.error) throw new Error(result.stderr || result.error?.message || 'Catalog database checks failed');
console.log(result.stdout + 'PASS: profiles match, edits/removals/listeners are fresh, and access remains service-only. QA changes rolled back.');
