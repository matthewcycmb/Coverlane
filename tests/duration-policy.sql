create function pg_temp.assert_policy(ok boolean, message text) returns void language plpgsql as $$ begin if ok is distinct from true then raise exception 'FAILED: %',message; end if; end; $$;
select pg_temp.assert_policy(not cl_duration_eligible('{"duration":19.999}'),'below twenty');
select pg_temp.assert_policy(cl_duration_eligible('{"duration":20}'),'inclusive twenty');
select pg_temp.assert_policy(not cl_duration_eligible('{"duration":"20"}'),'reject string');
select pg_temp.assert_policy(not cl_duration_eligible('{}'),'missing duration');
select pg_temp.assert_policy(cl_engagement_eligible('_bloodydrums_','{}'),'explicit account exception');
select pg_temp.assert_policy(not cl_engagement_eligible('another','{"likeCount":999,"rankingMetric":"views"}'),'exception cannot leak');
do $$
declare target text='qa_policy_'||substr(replace(gen_random_uuid()::text,'-',''),1,10); identity jsonb; m jsonb; result jsonb;
begin
 update cl_sync_config set enabled=true;
 insert into sf_creators(username,data) values(target,jsonb_build_object('username',target,'tracks','[]'::jsonb,'reviewOnly',true));
 insert into cl_sync_sources(username) values(target);
 result=cl_sync_api('claim',jsonb_build_object('username',target));
 identity=jsonb_build_object('username',target,'lease',result->'lease');
 m=jsonb_build_object('code','Short_1','artist',jsonb_build_object('username',target),'publishedAt',now(),'likeCount',1000,'duration',19.99,'videoUrl','https://cdn.cdninstagram.com/test.mp4');
 perform cl_sync_api('observe',identity||jsonb_build_object('reels',jsonb_build_array(m)));
 perform pg_temp.assert_policy(cl_sync_api('ready',identity)='[]'::jsonb,'metadata short excluded before download');
 m=m||jsonb_build_object('code','Measure_1','duration',22);
 perform cl_sync_api('observe',identity||jsonb_build_object('reels',jsonb_build_array(m)));
 perform pg_temp.assert_policy(jsonb_array_length(cl_sync_api('ready',identity))=1,'eligible metadata ready');
 begin
  perform cl_sync_api('publish',identity||jsonb_build_object('code','Measure_1','track',jsonb_build_object('id','Measure_1','duration',19.99)));
  raise exception 'FAILED: short audio published';
 exception when others then if sqlerrm not like '%Invalid processed track%' then raise; end if; end;
 perform cl_sync_api('duration-excluded',identity||jsonb_build_object('code','Measure_1','duration',19.99));
 perform cl_sync_api('observe',identity||jsonb_build_object('reels',jsonb_build_array(m)));
 perform pg_temp.assert_policy(cl_sync_api('ready',identity)='[]'::jsonb,'measured rejection survives metadata recheck');
 m=m||jsonb_build_object('code','Boundary_1','duration',20);
 perform cl_sync_api('observe',identity||jsonb_build_object('reels',jsonb_build_array(m)));
 result=cl_sync_api('asset-plan',identity||jsonb_build_object('code','Boundary_1'));
 insert into storage.objects(bucket_id,name,metadata) select 'songify-media',value,jsonb_build_object('size',1000) from jsonb_each_text(result);
 perform cl_sync_api('publish',identity||jsonb_build_object('code','Boundary_1','track',jsonb_build_object('id','Boundary_1','duration',20,'bytes',1000)));
 perform pg_temp.assert_policy((select data->'tracks'->0->>'duration'='20' from sf_creators where username=target),'twenty seconds published');
 result=sf_media_candidates(target||'-Boundary_1.m4a',target);
 perform pg_temp.assert_policy(result->0->'tracks'->0->>'duration'='20','media authorization receives duration');
 raise notice 'PASS duration boundary, metadata and actual-audio checks, durable exclusion, exception isolation, media lookup';
end;
$$;
