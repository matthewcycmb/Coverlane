-- Run only inside a transaction that is rolled back. No real profile is changed.
create function pg_temp.assert_true(ok boolean,message text) returns void language plpgsql as $$
begin if ok is distinct from true then raise exception 'Assertion failed: %',message; end if; end $$;

select pg_temp.assert_true(not has_function_privilege('anon','public.cl_follower_api(text,jsonb)','execute'),'anonymous clients cannot change counts');
select pg_temp.assert_true(not has_function_privilege('authenticated','public.cl_follower_api(text,jsonb)','execute'),'listeners cannot change counts');
select pg_temp.assert_true(not has_table_privilege('authenticated','public.cl_follower_refresh','update'),'listeners cannot change budget');
insert into cl_follower_sources(username) select username from sf_creators on conflict do nothing;
update cl_follower_sources set next_check_at=now()+interval '1 year';
update cl_follower_refresh set enabled=true,next_attempt_at=now(),job=null,lease=null,lease_until=null;
update cl_follower_refresh set additional_credit_usd=0,additional_credit_expires_at=null,additional_credit_authorized_at=null;
update cl_sync_config set monthly_provider_usd=100;
insert into sf_creators(username,data) values
 ('follower.test.one','{"username":"follower.test.one","source":"instagram","name":"One","followers":"9K","biography":"keep bio","overrides":{"banner":"owner-banner.jpg"},"tracks":[{"id":"test123","duration":25,"likeCount":1500,"audio":"fixture.m4a","publication":{"status":"published"}}]}'),
 ('follower.test.two','{"username":"follower.test.two","source":"instagram","followers":"88","tracks":[]}'),
 ('follower.test.gone','{"username":"follower.test.gone","source":"instagram","followers":"99","tracks":[]}'),
 ('follower.test.review','{"username":"follower.test.review","reviewOnly":true,"tracks":[]}'),
 ('follower.test.tiktok','{"username":"follower.test.tiktok","source":"tiktok","tracks":[]}'),
 ('follower.test.disabled','{"username":"follower.test.disabled","sync":{"enabled":false},"tracks":[]}');

do $$
declare response jsonb; saved_job jsonb; lease_id text; initial_tracks jsonb; spend_before numeric; before_count integer;
begin
 select count(*) into before_count from cl_sync_spend;
 response=cl_follower_api('claim','{"accountUsageUsd":4.49}');
 perform pg_temp.assert_true(response->>'status'='budget_paused','whole account guard');
 perform pg_temp.assert_true((select count(*) from cl_sync_spend)=before_count,'paused job never reserves/spends');
 update cl_follower_refresh set next_attempt_at=now();
 update cl_sync_config set monthly_provider_usd=0;
 response=cl_follower_api('claim','{"accountUsageUsd":0}');
 perform pg_temp.assert_true(response->>'status'='budget_paused','shared monthly budget');
 update cl_sync_config set monthly_provider_usd=100;
 update cl_follower_refresh set next_attempt_at=now();
 response=cl_follower_api('claim','{"accountUsageUsd":0}');
 lease_id=response->>'lease'; saved_job=response->'job';
 perform pg_temp.assert_true(response->>'status'='claimed','claims a due batch');
 perform pg_temp.assert_true(jsonb_array_length(saved_job->'usernames')=3,'only eligible public Instagram creators');
 perform pg_temp.assert_true(cl_follower_api('claim','{"accountUsageUsd":0}')->>'status'='busy','concurrent tick is excluded');
 perform pg_temp.assert_true((select count(*) from cl_sync_spend)=before_count+1,'one reservation per batch');
 perform cl_follower_api('starting',jsonb_build_object('lease',lease_id));
 perform cl_follower_api('started',jsonb_build_object('lease',lease_id,'runId','FollowerTestRun000'));
 perform cl_follower_api('started',jsonb_build_object('lease',lease_id,'runId','FollowerTestRun000'));
 -- An edit and deletion while the remote scrape runs must survive publication.
 update sf_creators set data=data||'{"biography":"new owner bio","overrides":{"banner":"new-owner-banner.jpg"}}' where username='follower.test.one';
 select data->'tracks' into initial_tracks from sf_creators where username='follower.test.one';
 update sf_creators set deleting=true where username='follower.test.gone';
 response=cl_follower_api('finish',jsonb_build_object('lease',lease_id,'runId','FollowerTestRun000','cost',0.0078,'results',
   '[{"username":"follower.test.one","followersCount":12345},{"username":"follower.test.two","error":"Missing count"},{"username":"follower.test.gone","followersCount":50}]'::jsonb));
 perform pg_temp.assert_true(response->>'updated'='1' and response->>'failed'='1' and response->>'skipped'='1','partial results are handled separately');
 perform pg_temp.assert_true((select data->>'followers'='12.3K' and data->>'followersCount'='12345' from sf_creators where username='follower.test.one'),'exact and compact count saved');
 perform pg_temp.assert_true((select data->'tracks'=initial_tracks and data->>'biography'='new owner bio' and data->'overrides'->>'banner'='new-owner-banner.jpg' from sf_creators where username='follower.test.one'),'atomic patch preserves music and owner edits');
 perform pg_temp.assert_true((select data->>'followers'='88' and not data ? 'followersUpdatedAt' from sf_creators where username='follower.test.two'),'failure preserves previous count and freshness');
 perform pg_temp.assert_true((select data->>'followers'='99' and deleting from sf_creators where username='follower.test.gone'),'removed creator is not updated');
 perform pg_temp.assert_true((select next_check_at>=now()+interval '24 hours' from cl_follower_sources where username='follower.test.one'),'one-day refresh cadence');
 perform pg_temp.assert_true((select failures=1 and next_check_at>=now()+interval '2 hours' from cl_follower_sources where username='follower.test.two'),'failure retry backoff');
 perform pg_temp.assert_true((select settled and amount=0.0078 from cl_sync_spend where id=(saved_job->>'reservation')::uuid),'settle provider cost');
 begin
   perform cl_follower_api('finish',jsonb_build_object('lease',lease_id,'runId','FollowerTestRun000','results','[]'::jsonb));
   raise exception 'Duplicate finish accepted';
 exception when others then
   if sqlerrm='Duplicate finish accepted' then raise; end if;
 end;
 -- Zero is a real count; missing numeric data is not coerced to zero.
 update cl_follower_sources set next_check_at=now() where username='follower.test.one';
 update cl_follower_refresh set next_attempt_at=now();
 response=cl_follower_api('claim','{"accountUsageUsd":0}'); lease_id=response->>'lease';
 perform cl_follower_api('starting',jsonb_build_object('lease',lease_id));
 perform cl_follower_api('started',jsonb_build_object('lease',lease_id,'runId','FollowerTestRun001'));
 response=cl_follower_api('finish',jsonb_build_object('lease',lease_id,'runId','FollowerTestRun001','results',
   '[{"username":"follower.test.one","followersCount":0}]'::jsonb));
 perform pg_temp.assert_true((select data->>'followers'='0' and data->>'followersCount'='0' from sf_creators where username='follower.test.one'),'legitimate decrease to zero');
 -- A creator imported after activation joins automatically.
 insert into sf_creators(username,data) values('follower.test.new','{"username":"follower.test.new","tracks":[]}');
 update cl_follower_refresh set next_attempt_at=now();
 response=cl_follower_api('claim','{"accountUsageUsd":0}'); lease_id=response->>'lease';
 perform pg_temp.assert_true(response->'job'->'usernames'='["follower.test.new"]','new creator joins without app release');
 perform cl_follower_api('starting',jsonb_build_object('lease',lease_id));
 update cl_follower_refresh set lease_until=now()-interval '1 second';
 select count(*) into before_count from cl_sync_spend;
 response=cl_follower_api('claim','{"accountUsageUsd":0}');
 perform pg_temp.assert_true(response->>'status'='needs_review','uncertain POST never starts another charged run');
 perform pg_temp.assert_true((select count(*) from cl_sync_spend)=before_count,'ambiguous job retains original reservation');
 -- An approved top-up is scoped to this cycle and cannot renew itself.
 update cl_follower_refresh set job=null,lease=null,lease_until=null,next_attempt_at=now(),additional_credit_usd=5,
   additional_credit_authorized_at=now(),additional_credit_expires_at=now()+interval '1 day';
 select coalesce(sum(amount),0) into spend_before from cl_sync_spend where created_at>=date_trunc('month',now());
 update cl_sync_config set monthly_provider_usd=spend_before;
 perform pg_temp.assert_true(cl_follower_credit_allowance()=5,'approved current-cycle credit available');
 response=cl_follower_api('claim','{"accountUsageUsd":4.67}');
 perform pg_temp.assert_true(response->>'status'='claimed','approved credit unblocks account and shared-ledger budgets');
 update cl_follower_refresh set job=null,lease=null,lease_until=null,next_attempt_at=now(),additional_credit_expires_at=now()-interval '1 second';
 perform pg_temp.assert_true(cl_follower_credit_allowance()=0,'expired credit never becomes a recurring allowance');
 response=cl_follower_api('claim','{"accountUsageUsd":4.67}');
 perform pg_temp.assert_true(response->>'status'='budget_paused','original guard resumes after credit expiration');
 update cl_follower_refresh set next_attempt_at=now(),additional_credit_expires_at=now()+interval '1 day';
 response=cl_follower_api('claim','{"accountUsageUsd":9.49}');
 perform pg_temp.assert_true(response->>'status'='budget_paused','top-up still enforces a maximum account spend');
end $$;
select 'Follower refresh database regressions passed (transaction will roll back).' as verification;
