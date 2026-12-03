-- Execute inside BEGIN/ROLLBACK; no fixture, charge or profile survives.
do $$ declare a uuid; b uuid;
begin
  if has_function_privilege('anon','public.cl_outreach_reserve(text,text,numeric)','execute')
    or has_function_privilege('authenticated','public.cl_outreach_reserve(text,text,numeric)','execute') then raise exception 'Public access to outreach reservation'; end if;
  update cl_sync_config set enabled=true,monthly_provider_usd=1000;
  a=cl_outreach_reserve('qa_outreach','outreach:qa_outreach:reserve',.02);
  b=cl_outreach_reserve('qa_outreach','outreach:qa_outreach:reserve',.02);
  if a<>b then raise exception 'Duplicate reservation'; end if;
  begin
    perform cl_outreach_reserve('another','outreach:qa_outreach:reserve',.02);
    raise exception 'Wrong owner accepted';
  exception when others then if sqlerrm<>'Reservation owner mismatch' then raise; end if; end;
  update cl_sync_config set monthly_provider_usd=0;
  update cl_follower_refresh set additional_credit_expires_at=now()-interval '1 second';
  begin
    perform cl_outreach_reserve('qa_outreach','outreach:qa_outreach:budget',.02);
    raise exception 'Budget overflow';
  exception when others then if sqlerrm<>'Monthly public-provider budget reached' then raise; end if; end;
end; $$;

-- A manual import shares the existing top-up; expiry removes its headroom.
do $$ declare spent numeric; reservation uuid;
begin
  select coalesce(sum(amount),0) into spent from cl_sync_spend where created_at>=date_trunc('month',now());
  update cl_sync_config set monthly_provider_usd=spent;
  update cl_follower_refresh set additional_credit_usd=5,
    additional_credit_authorized_at=now(),additional_credit_expires_at=now()+interval '1 day';
  reservation=cl_outreach_reserve('qa_outreach','outreach:qa_outreach:shared',1.35);
  if reservation is null then raise exception 'Shared credit did not permit initial discovery'; end if;
  update cl_follower_refresh set additional_credit_expires_at=now()-interval '1 second';
  -- Resuming a paid reservation cannot charge twice, even after expiry.
  if cl_outreach_reserve('qa_outreach','outreach:qa_outreach:shared',1.35)<>reservation then
    raise exception 'Expired allowance lost existing reservation'; end if;
  begin
    perform cl_outreach_reserve('qa_outreach','outreach:qa_outreach:expired',.02);
    raise exception 'Expired allowance granted new credit';
  exception when others then if sqlerrm<>'Monthly public-provider budget reached' then raise; end if; end;
end; $$;
