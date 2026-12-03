-- Run inside a transaction and always roll back these fixtures.
create function pg_temp.assert_music_queue(ok boolean,message text) returns void language plpgsql as $$
begin if ok is distinct from true then raise exception 'FAILED: %',message; end if; end $$;
select pg_temp.assert_music_queue(not exists(select 1 from sf_creators where username='qa_music_enqueue_scale'),'fixture must be isolated');
insert into sf_creators(username,data)
select 'qa_music_enqueue_scale',jsonb_build_object('username','qa_music_enqueue_scale','reviewOnly',true,'tracks',jsonb_agg(jsonb_build_object(
 'id','scale_'||i,'audio','scale_'||i||'.m4a','caption',(select string_agg(md5(i::text||'-'||j::text),' ') from generate_series(1,20) j),'duration',30,'likeCount',1000,'publication',jsonb_build_object('status','published'))))
from generate_series(1,450) i;
do $$ declare started timestamptz; elapsed double precision; begin
 started=clock_timestamp();
 update sf_creators set data=jsonb_set(data,'{reviewOnly}','false') where username='qa_music_enqueue_scale';
 elapsed=extract(epoch from clock_timestamp()-started)*1000;
 raise notice '450-song publication indexing: % ms',elapsed;
 perform pg_temp.assert_music_queue(elapsed<2000,'450-song indexing must finish below two seconds');
end $$;
select pg_temp.assert_music_queue((select count(*)=450 from cl_music_profiles where username='qa_music_enqueue_scale'),'all eligible tracks queued');
update cl_music_profiles set status='ready',attempts=2,profile='{"version":"music-v1","tags":["fixture"]}'
 where username='qa_music_enqueue_scale' and track_id='scale_1';
update sf_creators set data=data||'{"biography":"Updated biography"}' where username='qa_music_enqueue_scale';
select pg_temp.assert_music_queue((select status='ready' and attempts=2 and profile->'tags'='["fixture"]'::jsonb from cl_music_profiles where username='qa_music_enqueue_scale' and track_id='scale_1'),'unchanged audio retains completed analysis');
update sf_creators set data=jsonb_set(data,'{tracks}',(
 select jsonb_agg(case t->>'id'
  when 'scale_1' then t||'{"audio":"replacement.m4a"}'
  when 'scale_2' then t||'{"publication":{"status":"hidden"}}'
  when 'scale_3' then t||'{"duration":19}'
  when 'scale_4' then t||'{"likeCount":999}'
  else t end) from jsonb_array_elements(data->'tracks') t where t->>'id'<>'scale_5'
)) where username='qa_music_enqueue_scale';
select pg_temp.assert_music_queue((select count(*)=446 from cl_music_profiles where username='qa_music_enqueue_scale'),'hidden, short, low-like and removed songs leave analysis queue');
select pg_temp.assert_music_queue((select status='pending' and attempts=0 and audio_path='replacement.m4a' and profile->'tags'='[]'::jsonb from cl_music_profiles where username='qa_music_enqueue_scale' and track_id='scale_1'),'replacement audio resets only its analysis');
update sf_creators set data=jsonb_set(data,'{reviewOnly}','true') where username='qa_music_enqueue_scale';
select pg_temp.assert_music_queue((select count(*)=0 from cl_music_profiles where username='qa_music_enqueue_scale'),'staged profile has no queued analysis');
select pg_temp.assert_music_queue(not has_table_privilege('authenticated','cl_music_profiles','select'),'listener access remains denied');
