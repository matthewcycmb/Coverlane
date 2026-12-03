-- Executed in a rolled-back transaction; no messages or real account mutations.
do $$
declare u uuid=gen_random_uuid(); target text='qa_duration_'||substr(replace(gen_random_uuid()::text,'-',''),1,8); p uuid; songs jsonb; keys jsonb; e jsonb;
begin
 insert into auth.users(id,email,email_confirmed_at) values(u,u||'@example.invalid',now());
 songs=jsonb_build_array(
  jsonb_build_object('id','short','audio','qa-short.m4a','duration',19.99,'likeCount',1000000,'publication',jsonb_build_object('status','published')),
  jsonb_build_object('id','a','audio','qa-a.m4a','duration',20,'likeCount',1000,'publication',jsonb_build_object('status','published')),
  jsonb_build_object('id','b','audio','qa-b.m4a','duration',30,'likeCount',2000,'publication',jsonb_build_object('status','published')),
  jsonb_build_object('id','c','audio','qa-c.m4a','duration',40,'likeCount',3000,'publication',jsonb_build_object('status','published')));
 insert into sf_creators(username,data) values(target,jsonb_build_object('username',target,'tracks',songs));
 if (select count(*) from cl_music_profiles where username=target)<>3 then raise exception 'Analysis queue did not exclude short audio'; end if;
 perform set_config('request.jwt.claim.sub',u::text,true);
 keys=jsonb_build_array(target||'/short',target||'/a',target||'/b',target||'/c');
 p=cl_prepare_first_playlist(jsonb_build_object('name','Duration QA','tracks',keys));
 if (select cardinality(track_ids)<>3 or (target||'/short')=any(track_ids) from cl_playlists where id=p) then raise exception 'First playlist accepted a short recording'; end if;
 e=jsonb_build_object('id',gen_random_uuid(),'username',target,'trackId','short','at',extract(epoch from now())*1000,'heardMs',5000,'durationMs',19990,'coverage',0.25,'reason','progress','manual',true,'context','verification');
 perform cl_record_listens(jsonb_build_array(e));
 if exists(select 1 from cl_listening_events where user_id=u) then raise exception 'Short audio was accepted for recommendation history'; end if;
 e=e||jsonb_build_object('id',gen_random_uuid(),'trackId','a','durationMs',20000);
 perform cl_record_listens(jsonb_build_array(e));
 if (select count(*) from cl_listening_events where user_id=u)<>1 then raise exception 'Boundary-duration listening event was rejected'; end if;
 delete from sf_creators where username=target;
 delete from auth.users where id=u;
 raise notice 'PASS duration eligibility across onboarding, analysis and listening history';
end $$;
