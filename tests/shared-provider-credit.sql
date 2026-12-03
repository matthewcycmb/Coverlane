-- Transactional regression; every fixture and budget change is rolled back.
create function pg_temp.assert_credit(ok boolean,message text) returns void language plpgsql as $$
begin if ok is distinct from true then raise exception 'FAILED: %',message; end if; end $$;
select pg_temp.assert_credit(not has_function_privilege('anon','public.cl_provider_credit_allowance()','execute'),'allowance stays private');
select pg_temp.assert_credit(not has_function_privilege('authenticated','public.cl_provider_credit_allowance()','execute'),'listeners cannot change allowance');
do $$
declare health jsonb; claim jsonb; identity jsonb; job jsonb; spent numeric; failed boolean; response jsonb;
  name text='qa_credit_'||substr(replace(gen_random_uuid()::text,'-',''),1,12);
begin
  update cl_sync_config set enabled=true,monthly_provider_usd=4,max_run_usd=.35;
  update cl_follower_refresh set additional_credit_usd=5,additional_credit_authorized_at=now(),additional_credit_expires_at=now()+interval '1 day';
  health=cl_sync_api('health');
  perform pg_temp.assert_credit((health->>'monthlyProviderLimit')::numeric=9,'one shared top-up, not two');
  perform pg_temp.assert_credit((health->>'accountCreditCeiling')::numeric=9.5,'account includes one top-up');
  insert into sf_creators(username,data) values(name,jsonb_build_object('username',name,'source','instagram','reviewOnly',true,'tracks','[]'::jsonb));
  insert into cl_sync_sources(username) values(name);
  claim=cl_sync_api('claim',jsonb_build_object('username',name));
  identity=jsonb_build_object('username',name,'lease',claim->'lease');
  select coalesce(sum(amount),0) into spent from cl_sync_spend where created_at>=date_trunc('month',now());
  -- Model spend by the follower job in the SAME ledger. Stop both at the same cap.
  insert into cl_sync_spend(username,amount,settled) values('__followers__',greatest(0,8.7-spent),true);
  failed=false;
  begin perform cl_sync_api('reserve',identity||'{"kind":"discover"}');
  exception when others then if sqlerrm not like '%budget reached%' then raise; end if; failed=true; end;
  perform pg_temp.assert_credit(failed,'follower spend reduces Reel headroom');
  delete from cl_sync_spend where username='__followers__';
  delete from cl_sync_spend where created_at>=date_trunc('month',now());
  insert into cl_sync_spend(username,amount,settled) values('__followers__',4.1,true);
  job=cl_sync_api('reserve',identity||'{"kind":"discover"}');
  perform pg_temp.assert_credit(job->>'reservation' is not null,'Reels can use approved top-up above original cap');
  perform pg_temp.assert_credit((cl_sync_api('health')->>'pendingProviderReservations')::numeric=.35,'unbilled reservations visible to both workers');
  perform cl_sync_api('provider-started',identity||'{"runId":"creditFixtureRun00"}');
  perform cl_sync_api('job-complete',identity||'{"complete":true,"cost":0.01}');
  update cl_follower_refresh set additional_credit_expires_at=now()-interval '1 second';
  perform pg_temp.assert_credit(cl_provider_credit_allowance()=0,'top-up expires instead of renewing monthly');
  health=cl_sync_api('health');
  perform pg_temp.assert_credit((health->>'monthlyProviderLimit')::numeric=4 and (health->>'accountCreditCeiling')::numeric=4.5,'original limits restored');
  failed=false;
  begin perform cl_sync_api('reserve',identity||'{"kind":"discover"}');
  exception when others then if sqlerrm not like '%budget reached%' then raise; end if; failed=true; end;
  perform pg_temp.assert_credit(failed,'expired credit cannot authorize a new job');

  update cl_follower_refresh set additional_credit_expires_at=now()+interval '1 day',enabled=true,
    next_attempt_at=now(),job=null,lease=null,lease_until=null;
  update cl_follower_sources set next_check_at=now()+interval '1 year';
  update sf_creators set data=data||'{"reviewOnly":false}' where username=name;
  insert into cl_follower_sources(username) values(name);
  insert into cl_sync_spend(username,amount) values(name,.35);
  response=cl_follower_api('claim','{"accountUsageUsd":9.2}');
  perform pg_temp.assert_credit(response->>'status'='budget_paused','follower job includes unbilled Reel reservations');
end $$;
