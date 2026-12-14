-- Run only inside the rollback transaction in scripts/test-legal-db.mjs.
insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values
('71200000-0000-4000-8000-000000000001','legal-current@example.invalid',now(),'{"terms_version":"2026-12-07"}'),
('71200000-0000-4000-8000-000000000002','legal-legacy@example.invalid',now(),'{"terms_version":"2026-11-30"}'),
('71200000-0000-4000-8000-000000000003','legal-no-consent@example.invalid',now(),'{}');
insert into sf_creators(username,data) values
('qa_legal_a','{"username":"qa_legal_a","name":"Legal A","reviewOnly":false,"tracks":[]}'),
('qa_legal_b','{"username":"qa_legal_b","name":"Legal B","reviewOnly":false,"tracks":[]}'),
('qa_legal_c','{"username":"qa_legal_c","name":"Legal C","reviewOnly":false,"tracks":[]}');
do $$ begin
  if (select count(*) from cl_legal_acceptances where user_id::text like '71200000-%') <> 2 then raise exception 'Invented or missing acceptance'; end if;
  if exists(select 1 from cl_legal_acceptances where user_id='71200000-0000-4000-8000-000000000004') then raise exception 'Backfilled consent on deployment'; end if;
end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub','71200000-0000-4000-8000-000000000001',true);
do $$ declare result jsonb; details jsonb := '{"name":"Current","birthday":"2000-01-01","artists":["qa_legal_a","qa_legal_b","qa_legal_c"],"sounds":[],"marketing":false}'; begin
  if (select count(*) from cl_legal_acceptances) <> 1 then raise exception 'Cross-account acceptance leak'; end if;
  begin insert into cl_legal_acceptances values(auth.uid(),'2026-12-07','account',now()); raise exception 'Direct receipt forgery allowed'; exception when insufficient_privilege then null; end;
  begin update cl_legal_acceptances set recorded_at=now()-interval '1 year'; raise exception 'Receipt time editable'; exception when insufficient_privilege then null; end;
  begin delete from cl_legal_acceptances; raise exception 'Receipt deletable by client'; exception when insufficient_privilege then null; end;
  begin perform cl_complete_onboarding(details); raise exception 'Missing terms accepted'; exception when others then if sqlerrm<>'Enter your name and accept the terms' then raise; end if; end;
  begin perform cl_complete_onboarding(details || '{"termsVersion":null}'); raise exception 'Null terms accepted'; exception when others then if sqlerrm<>'Enter your name and accept the terms' then raise; end if; end;
  begin perform cl_complete_onboarding(details || '{"termsVersion":"2099-01-01"}'); raise exception 'Unknown terms accepted'; exception when others then if sqlerrm<>'Enter your name and accept the terms' then raise; end if; end;
  result := cl_complete_onboarding(details || '{"termsVersion":"2026-12-07"}');
  if result->>'ok'<>'true' or (select terms_version from cl_onboarding where user_id=auth.uid())<>'2026-12-07' then raise exception 'Current acceptance overwritten'; end if;
end $$;
select set_config('request.jwt.claim.sub','71200000-0000-4000-8000-000000000002',true);
do $$ begin
  perform cl_complete_onboarding('{"name":"Legacy","birthday":"2000-01-01","termsVersion":"2026-11-30","artists":["qa_legal_a","qa_legal_b","qa_legal_c"],"sounds":[]}');
  if (select terms_version from cl_onboarding where user_id=auth.uid())<>'2026-11-30' then raise exception 'Legacy consent falsely upgraded'; end if;
end $$;
reset role;
update auth.users set raw_user_meta_data=raw_user_meta_data||'{"display_name":"Changed"}' where id='71200000-0000-4000-8000-000000000001';
do $$ begin
  if (select count(*) from cl_legal_acceptances where user_id='71200000-0000-4000-8000-000000000001' and source='account') <> 1 then raise exception 'Duplicate acknowledgment on unrelated edit'; end if;
end $$;
delete from auth.users where id='71200000-0000-4000-8000-000000000001';
do $$ begin
  if exists(select 1 from cl_legal_acceptances where user_id='71200000-0000-4000-8000-000000000001') then raise exception 'Account deletion retained acknowledgment'; end if;
end $$;
set local role anon;
do $$ begin
  begin perform * from cl_legal_acceptances; raise exception 'Public acknowledgment table'; exception when insufficient_privilege then null; end;
end $$;
reset role;
