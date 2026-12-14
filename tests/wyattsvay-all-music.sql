-- Run inside a transaction and roll back, including the fixture publication.
create function pg_temp.assert_wyatt_all_music(ok boolean, message text) returns void language plpgsql as $$ begin if ok is distinct from true then raise exception 'FAILED: %',message; end if; end; $$;
select pg_temp.assert_wyatt_all_music(cl_duration_eligible('wyattsvay','{"duration":18.737}'),'requested short Reel');
select pg_temp.assert_wyatt_all_music(not cl_duration_eligible('other','{"duration":18.737,"creatorUsername":"wyattsvay"}'),'canonical owner, not track flag');
select pg_temp.assert_wyatt_all_music(not cl_duration_eligible('wyattsvay','{"duration":0}'),'zero audio excluded');
select pg_temp.assert_wyatt_all_music(not cl_duration_eligible('wyattsvay','{"duration":"19"}'),'non-numeric duration excluded');
select pg_temp.assert_wyatt_all_music(cl_engagement_eligible('wyattsvay','{"likeCount":null}'),'hidden likes included');
select pg_temp.assert_wyatt_all_music(cl_engagement_eligible('wyattsvay','{"likeCount":1}'),'low likes included');
select pg_temp.assert_wyatt_all_music(not cl_engagement_eligible('other','{"likeCount":999,"creatorUsername":"wyattsvay"}'),'normal engagement rule preserved');
do $$
declare target text='wyattsvay'; identity jsonb; media jsonb; result jsonb; code text='QaAll_'||substr(replace(gen_random_uuid()::text,'-',''),1,10);
begin
 perform pg_temp.assert_wyatt_all_music(not exists(select 1 from cl_sync_sources where username=target and (lease is not null or job is not null)),'no concurrent importer');

 -- Administrative restoration is isolated to this rolled-back test transaction.
 delete from sf_deleted_creators where username_hash=encode(sha256(convert_to(target,'UTF8')),'hex');
 update sf_creators set data=jsonb_set(jsonb_set(data,'{reviewOnly}','false'),'{sync}',coalesce(data->'sync','{}')||'{"enabled":true}') where username=target;
 update cl_sync_config set enabled=true;
 update cl_sync_sources set enabled=true,next_scan_at=now()-interval '1 minute',retry_after=now()-interval '1 minute',last_error=null,failures=0 where username=target;
 result=cl_sync_api('claim',jsonb_build_object('username',target));
 identity=jsonb_build_object('username',target,'lease',result->'lease');
 media=jsonb_build_object('code',code,'artist',jsonb_build_object('username',target),'publishedAt',now(),'likeCount',null,'duration',18.737,'videoUrl','https://cdn.cdninstagram.com/test.mp4');
 perform cl_sync_api('observe',identity||jsonb_build_object('reels',jsonb_build_array(media)));
 perform pg_temp.assert_wyatt_all_music(exists(select 1 from cl_sync_candidates c where c.username=target and c.code=media->>'code' and status='eligible'),'short hidden-like Reel eligible');
 result=cl_sync_api('asset-plan',identity||jsonb_build_object('code',code));
 insert into storage.objects(bucket_id,name,metadata) select 'songify-media',value,jsonb_build_object('size',1024) from jsonb_each_text(result);
 perform cl_sync_api('publish',identity||jsonb_build_object('code',code,'track',jsonb_build_object('id',code,'duration',18.737,'bytes',1024)));
 perform pg_temp.assert_wyatt_all_music(exists(select 1 from sf_creators c cross join lateral jsonb_array_elements(c.data->'tracks') t where c.username=target and t->>'id'=code and t->'likeCount'='null'::jsonb and (t->>'duration')::numeric=18.737),'published with real duration and no invented likes');
 raise notice 'PASS all-Reels observation, upload plan, publication, duration and creator isolation';
end $$;

select pg_temp.assert_wyatt_all_music(cl_duration_eligible('jaydenspiano','{"duration":12}') and cl_engagement_eligible('loo_pp10','{}'),'previous exceptions preserved');
select pg_temp.assert_wyatt_all_music(not cl_duration_eligible('wyattsvay','{"duration":14401}'),'duration bound preserved');
select pg_temp.assert_wyatt_all_music(not cl_duration_eligible('other','{"duration":18,"importPolicy":"all-reels","creatorUsername":"wyattsvay"}'),'forged policy ignored');
select pg_temp.assert_wyatt_all_music(cl_duration_eligible('upload-owner','{"source":"upload","creatorUsername":"upload-owner","uploadId":"11111111-1111-4111-8111-111111111111","id":"upload-11111111111141118111111111111111","duration":5}'),'direct upload duration wrapper preserved');
