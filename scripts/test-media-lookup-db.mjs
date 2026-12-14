// Roll back the index, function changes, and QA rows after testing live-sized
// data. Run with --deployed to verify the installed migration without replacing it.
import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const deployed = process.argv.includes('--deployed');
const sql = `begin;
set local statement_timeout='30s'; set local lock_timeout='2s';
insert into public.sf_creators(username,data) values ('qa_media_index','{
 "reviewOnly":true,"avatar":"qa-avatar.jpg","banner":"qa-banner.jpg",
 "overrides":{"avatar":"qa-override.jpg","banner":"qa-override-banner.jpg","playlistCover":"qa-cover.jpg"},
 "creatorPlaylists":[{"id":"list","cover":"qa-list.jpg"}],
 "trackEdits":{"hidden":{"artwork":"qa-edited.jpg"}},
 "tracks":[{"id":"public","audio":"qa-public.m4a","video":"qa-public.mp4","artwork":"qa-public.jpg","duration":30,"likeCount":2000,"publication":{"status":"published"}},
 {"id":"hidden","audio":"qa-hidden.m4a","video":"qa-hidden.mp4","artwork":"qa-hidden.jpg","duration":30,"likeCount":2000,"publication":{"status":"hidden"}}]}');
create temporary table expected_media(file text,owner_name text,result jsonb);
insert into expected_media
select f,o,public.sf_media_candidates(f,o) from unnest(array['qa-avatar.jpg','qa-banner.jpg','qa-override.jpg','qa-override-banner.jpg','qa-cover.jpg','qa-list.jpg','qa-edited.jpg','qa-public.m4a','qa-public.mp4','qa-public.jpg','qa-hidden.m4a','qa-hidden.mp4','qa-hidden.jpg','missing.mp4','owner-qa_media_index-new.jpg','sxminh0-DfaBJdJyn5O.mp4']) f cross join unnest(array[null,'qa_media_index']) o;
${deployed ? '' : readFileSync('supabase/migrations/20261205050000_index_media_references.sql', 'utf8')}
do $$ declare sample record; current_result jsonb; begin
 for sample in select * from expected_media loop
   current_result=public.sf_media_candidates(sample.file,sample.owner_name);
   if not (current_result @> sample.result and sample.result @> current_result) then raise exception 'Media authorization candidates changed for %',sample.file; end if;
 end loop;
 if not exists(select 1 from pg_index i join pg_class c on c.oid=i.indexrelid where c.relname='sf_creators_media_files_idx' and i.indisvalid) then raise exception 'Media index missing'; end if;
 update public.sf_creators set data=jsonb_set(data,'{tracks,0,video}','"qa-new.mp4"') where username='qa_media_index';
 if public.sf_media_candidates('qa-public.mp4',null)<>'[]' then raise exception 'Index retained removed reference'; end if;
 if jsonb_array_length(public.sf_media_candidates('qa-new.mp4',null))<>1 then raise exception 'Index missed new reference'; end if;
 update public.sf_creators set deleting=true where username='qa_media_index';
 if public.sf_media_candidates('qa-new.mp4',null)->0->>'deleting'<>'true' then raise exception 'Deletion visibility became stale'; end if;
end $$;
set local role service_role;
select jsonb_array_length(public.sf_media_candidates('qa-new.mp4',null)) as service_candidates;
reset role;
set local role authenticated;
do $$ begin begin perform public.sf_media_candidates('qa-new.mp4',null); raise exception 'Private RPC exposed'; exception when insufficient_privilege then null; end; end $$;
reset role;
explain(analyze,buffers) select public.sf_media_candidates('sxminh0-DfaBJdJyn5O.mp4',null);
rollback;`;
const r = spawnSync('psql', [readFileSync('supabase/.temp/pooler-url', 'utf8').trim(), '-X', '-q', '-v', 'ON_ERROR_STOP=1'], {
 input: sql, encoding: 'utf8', timeout: 90000,
 env: { ...process.env, PGPASSWORD: readFileSync('.data/private/songify-supabase-database-password', 'utf8').trim(), PGSSLMODE: 'require', PGCONNECT_TIMEOUT: '10' },
});
if (r.status) throw new Error(r.stderr || r.error?.message || 'Database verification failed');
if (process.env.MEDIA_LOOKUP_REPORT) writeFileSync(process.env.MEDIA_LOOKUP_REPORT, r.stdout);
console.log(r.stdout + 'PASS: indexed lookup matches existing authorization candidates, updates immediately, and remains service-only. QA changes rolled back.');
