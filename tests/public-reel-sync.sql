-- Run with the migration inside one transaction and ROLLBACK. Never publishes fixtures.
create function pg_temp.check_sync(ok boolean, label text) returns void language plpgsql as $$
begin if ok is distinct from true then raise exception 'FAILED: %',label; end if; end; $$;
select pg_temp.check_sync(not has_function_privilege('anon','public.cl_sync_api(text,jsonb)','execute'),'anonymous RPC denied');
select pg_temp.check_sync(not has_function_privilege('authenticated','public.cl_sync_api(text,jsonb)','execute'),'listener RPC denied');
select pg_temp.check_sync(not has_table_privilege('authenticated','public.cl_sync_candidates','select'),'candidate metadata private');
do $$
declare name text='qa_sync_'||substr(replace(gen_random_uuid()::text,'-',''),1,12);
  identity jsonb; claim jsonb; observation jsonb; job jsonb; p jsonb; old_snapshot jsonb; result jsonb; n integer;
begin
  update cl_follower_refresh set additional_credit_usd=0,additional_credit_expires_at=null,additional_credit_authorized_at=null;
  update cl_sync_config set enabled=true,monthly_provider_usd=4,max_run_usd=.1;
  old_snapshot=jsonb_build_object('username',name,'source','instagram','reviewOnly',true,'name','QA','overrides',jsonb_build_object('name','Owner name'),
    'tracks',jsonb_build_array(
      jsonb_build_object('id','Saved_old','title','Saved','audio','old.m4a','likeCount',2000,'publication',jsonb_build_object('status','published')),
      jsonb_build_object('id','Hidden_old','audio','hidden.m4a','likeCount',3000,'publication',jsonb_build_object('status','hidden','reviewedAt',now())),
      jsonb_build_object('id','Deleted_old','audio','deleted.m4a','likeCount',4000,'publication',jsonb_build_object('status','deleted'))));
  insert into sf_creators(username,data) values(name,old_snapshot);
  insert into cl_sync_sources(username) values(name);
  claim=cl_sync_api('claim',jsonb_build_object('username',name));
  perform pg_temp.check_sync(claim->>'username'=name,'creator claimed');
  identity=jsonb_build_object('username',name,'lease',claim->'lease');
  perform pg_temp.check_sync(cl_sync_api('claim',jsonb_build_object('username',name)) is null,'overlapping worker excluded');
  observation=jsonb_build_object('code','NewReel_1','artist',jsonb_build_object('username',name),'title','New song','publishedAt',now(),'likeCount',999,'videoUrl','https://cdn.cdninstagram.com/video.mp4');
  perform cl_sync_api('observe',identity||jsonb_build_object('reels',jsonb_build_array(observation)));
  perform pg_temp.check_sync(cl_sync_api('ready',identity)='[]'::jsonb,'999 likes not eligible');
  perform cl_sync_api('observe',identity||jsonb_build_object('reels',jsonb_build_array(observation||jsonb_build_object('likeCount',null))));
  perform pg_temp.check_sync(cl_sync_api('ready',identity)='[]'::jsonb,'unknown likes not eligible');
  job=cl_sync_api('reserve',identity||jsonb_build_object('kind','recheck','codes',jsonb_build_array('NewReel_1')));
  perform cl_sync_api('provider-started',identity||jsonb_build_object('runId','abcdefghijklmnop'));
  perform cl_sync_api('observe',identity||jsonb_build_object('reels',jsonb_build_array(observation||jsonb_build_object('likeCount',1000))));
  perform cl_sync_api('job-complete',identity||jsonb_build_object('complete',true,'cost',.0036));
  perform pg_temp.check_sync(jsonb_array_length(cl_sync_api('ready',identity))=1,'later 1000 likes eligible');
  perform cl_sync_api('candidate-failed',identity||jsonb_build_object('code','NewReel_1','message','Temporary media failure'));
  perform cl_sync_api('observe',identity||jsonb_build_object('reels',jsonb_build_array(observation||jsonb_build_object('likeCount',1001))));
  perform cl_sync_api('candidate-failed',identity||jsonb_build_object('code','NewReel_1','message','Temporary media failure'));
  perform pg_temp.check_sync((select failures=2 and next_check_at>=now()+interval '4 hours' from cl_sync_candidates where username=name and code='NewReel_1'),'media backoff survives metadata refresh');
  perform cl_sync_api('observe',identity||jsonb_build_object('reels',jsonb_build_array(observation||jsonb_build_object('likeCount',1000))));
  p=jsonb_build_object('id','NewReel_1','duration',30,'bytes',1000,'color','#345678');
  begin
    perform cl_sync_api('publish',identity||jsonb_build_object('code','NewReel_1','track',p));
    raise exception 'FAILED: publication without media succeeded';
  exception when others then if sqlerrm not like '%Processed media is not uploaded%' then raise; end if; end;
  result=cl_sync_api('asset-plan',identity||jsonb_build_object('code','NewReel_1'));
  insert into storage.objects(bucket_id,name,metadata) select 'songify-media',value,jsonb_build_object('size',1000) from jsonb_each_text(result);
  perform cl_sync_api('publish',identity||jsonb_build_object('code','NewReel_1','track',p));
  select data into result from sf_creators where username=name;
  perform pg_temp.check_sync(jsonb_array_length(result->'tracks')=4,'new song added once');
  perform pg_temp.check_sync((select (value->>'likeCount')::int=1000 from jsonb_array_elements(result->'tracks') where value->>'id'='NewReel_1'),'current verified likes used');
  perform cl_sync_api('observe',identity||jsonb_build_object('reels',jsonb_build_array(observation||jsonb_build_object('likeCount',5500))));
  perform pg_temp.check_sync(cl_sync_api('ready',identity)='[]'::jsonb,'repeat discovery avoids media download');
  perform sf_api('import',name,old_snapshot);
  select data into result from sf_creators where username=name;
  perform pg_temp.check_sync(jsonb_array_length(result->'tracks')=4,'stale Mac snapshot retains cloud song');
  perform pg_temp.check_sync(result->'tracks'->0->>'id'='NewReel_1','most liked sorts first');
  perform pg_temp.check_sync(result->'overrides'->>'name'='Owner name','owner edits retained');
  perform sf_api('track',name,jsonb_build_object('trackId','NewReel_1','status','deleted'));
  perform cl_sync_api('observe',identity||jsonb_build_object('reels',jsonb_build_array(observation||jsonb_build_object('likeCount',9000))));
  perform pg_temp.check_sync(cl_sync_api('ready',identity)='[]'::jsonb,'deleted song cannot be resurrected');
  perform sf_api('import',name,old_snapshot||jsonb_build_object('tracks',(old_snapshot->'tracks')||jsonb_build_array(observation||jsonb_build_object('id','NewReel_1','likeCount',9000,'publication',jsonb_build_object('status','published')))));
  select data into result from sf_creators where username=name;
  perform pg_temp.check_sync((select value->'publication'->>'status'='deleted' from jsonb_array_elements(result->'tracks') where value->>'id'='NewReel_1'),'stale import respects tombstone');
  job=cl_sync_api('reserve',identity||jsonb_build_object('kind','discover'));
  perform cl_sync_api('provider-started',identity||jsonb_build_object('runId','abcdefghijklmnop'));
  perform cl_sync_api('job-complete',identity||jsonb_build_object('complete',false,'cost',.02));
  select to_jsonb(s) into result from cl_sync_sources s where username=name;
  perform pg_temp.check_sync((result->>'scan_since')::timestamptz=(claim->>'since')::timestamptz,'partial discovery keeps watermark');
  perform pg_temp.check_sync(result->'last_success_at'='null'::jsonb,'partial discovery is not healthy success');
  job=cl_sync_api('reserve',identity||jsonb_build_object('kind','probe'));
  perform cl_sync_api('provider-started',identity||jsonb_build_object('runId','abcdefghijklmnop'));
  perform cl_sync_api('job-complete',identity||jsonb_build_object('complete',true,'cost',.0036));
  select to_jsonb(s) into result from cl_sync_sources s where username=name;
  perform pg_temp.check_sync((result->>'scan_since')::timestamptz>(claim->>'since')::timestamptz,'verified empty probe advances watermark');
  job=cl_sync_api('reserve',identity||jsonb_build_object('kind','discover'));
  perform cl_sync_api('provider-started',identity||jsonb_build_object('runId','abcdefghijklmnop'));
  perform cl_sync_api('failed',identity||jsonb_build_object('message','Provider unavailable','terminal',true,'cost',.0036));
  perform pg_temp.check_sync((select settled and amount=.0036 from cl_sync_spend where id=(job->>'reservation')::uuid),'failed run settles actual cost');
  perform pg_temp.check_sync((select s.job is null from cl_sync_sources s where username=name),'terminal failed run is cleared');
  perform pg_temp.check_sync(cl_sync_api('claim',jsonb_build_object('username',name)) is null,'failure retry backoff');
  update cl_sync_sources set retry_after=now()-interval '1 minute',next_scan_at=now()-interval '1 minute' where username=name;
  claim=cl_sync_api('claim',jsonb_build_object('username',name));
  begin perform cl_sync_api('heartbeat',identity);raise exception 'FAILED: stale lease accepted';
  exception when others then if sqlerrm not like '%Sync lease expired%' then raise; end if; end;
  identity=jsonb_build_object('username',name,'lease',claim->'lease');
  update cl_sync_config set monthly_provider_usd=0;
  begin perform cl_sync_api('reserve',identity||jsonb_build_object('kind','discover'));raise exception 'FAILED: budget exceeded';
  exception when others then if sqlerrm not like '%budget reached%' then raise; end if; end;
  perform sf_api('delete-start',name,'{}');
  begin perform cl_sync_api('observe',identity||jsonb_build_object('reels',jsonb_build_array(observation)));raise exception 'FAILED: deleted creator accepted';
  exception when others then if sqlerrm not like '%Creator is removed%' then raise; end if; end;
  perform sf_api('delete-finish',name,'{}');
  perform pg_temp.check_sync(not exists(select 1 from cl_sync_sources where username=name),'creator deletion removes schedule');
  perform pg_temp.check_sync(not exists(select 1 from cl_sync_candidates where username=name),'creator deletion removes pending candidates');
  raise notice 'PASS: leases, 999/1000/hidden likes, media readiness, duplicates, stale snapshots, ranking, owner edits, tombstones, partial watermarks, backoff, budget and removal';
end;
$$;
