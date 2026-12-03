-- Initial creator imports use the same already-authorized, expiring allowance
-- as scheduled Reel/follower refreshes. No separate allowance is granted here.
create or replace function public.cl_outreach_reserve(target text, request_key text, amount numeric)
returns uuid language plpgsql set search_path=public,pg_temp as $$
declare cfg cl_sync_config; reservation uuid; prior cl_sync_spend;
begin
  if target !~ '^[a-z0-9_][a-z0-9_.]{0,29}$' or request_key !~ '^outreach:[a-z0-9_.:-]{1,120}$'
    or amount is null or amount<0.01 or amount>1.5 then raise exception 'Invalid outreach reservation'; end if;
  select * into cfg from cl_sync_config where id for update;
  if not cfg.enabled then raise exception 'Sync disabled'; end if;
  select * into prior from cl_sync_spend where provider_run=request_key;
  if found then
    if prior.username<>target then raise exception 'Reservation owner mismatch'; end if;
    return prior.id;
  end if;
  if (select coalesce(sum(s.amount),0) from cl_sync_spend s where created_at>=date_trunc('month',now()))+amount>cfg.monthly_provider_usd+cl_provider_credit_allowance() then
    raise exception 'Monthly public-provider budget reached';
  end if;
  insert into cl_sync_spend(username,amount,provider_run) values(target,amount,request_key) returning id into reservation;
  return reservation;
end;
$$;
revoke all on function public.cl_outreach_reserve(text,text,numeric) from public,anon,authenticated;
grant execute on function public.cl_outreach_reserve(text,text,numeric) to service_role;
