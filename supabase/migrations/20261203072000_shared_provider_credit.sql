-- The already approved top-up is one shared allowance, not a second grant for
-- Reel imports. Its existing authorization and expiry still govern both jobs.
create function public.cl_provider_credit_allowance() returns numeric
language sql stable set search_path=public,pg_temp as $$
  select coalesce(cl_follower_credit_allowance(),0)
$$;
revoke all on function public.cl_provider_credit_allowance() from public,anon,authenticated;
grant execute on function public.cl_provider_credit_allowance() to service_role;

do $$
declare definition text;
begin
  select pg_get_functiondef('public.cl_sync_api(text,jsonb)'::regprocedure) into definition;
  if position('''monthlyProviderLimit'',cfg.monthly_provider_usd,' in definition)=0
    or position('total+cfg.max_run_usd>cfg.monthly_provider_usd then' in definition)=0 then
    raise exception 'Reel budget definition changed; review before applying shared credit';
  end if;
  definition=replace(definition,'''monthlyProviderLimit'',cfg.monthly_provider_usd,',
    '''monthlyProviderLimit'',cfg.monthly_provider_usd+cl_provider_credit_allowance(),
      ''baseMonthlyProviderLimit'',cfg.monthly_provider_usd,
      ''additionalCreditUsd'',cl_provider_credit_allowance(),
      ''additionalCreditExpiresAt'',(select additional_credit_expires_at from cl_follower_refresh where id),
      ''accountCreditCeiling'',(select free_credit_ceiling from cl_follower_refresh where id)+cl_provider_credit_allowance(),
      ''maxRunCharge'',cfg.max_run_usd,
      ''pendingProviderReservations'',(select coalesce(sum(amount),0) from cl_sync_spend where not settled and created_at>=date_trunc(''month'',now())),');
  definition=replace(definition,'total+cfg.max_run_usd>cfg.monthly_provider_usd then',
    'total+cfg.max_run_usd>cfg.monthly_provider_usd+cl_provider_credit_allowance() then');
  execute definition;

  select pg_get_functiondef('public.cl_follower_api(text,jsonb)'::regprocedure) into definition;
  if position('usage+amount>cfg.free_credit_ceiling+cl_follower_credit_allowance() then' in definition)=0 then
    raise exception 'Follower budget definition changed; review before sharing reservations';
  end if;
  -- A running Reel job may not yet appear in Apify usage. Count its reservation
  -- conservatively too, so a simultaneous daily follower check keeps headroom.
  definition=replace(definition,'usage+amount>cfg.free_credit_ceiling+cl_follower_credit_allowance() then',
    'usage+amount+(select coalesce(sum(s.amount),0) from cl_sync_spend s where not s.settled and s.created_at>=date_trunc(''month'',now()))>cfg.free_credit_ceiling+cl_provider_credit_allowance() then');
  definition=replace(definition,'budget+cl_follower_credit_allowance() then','budget+cl_provider_credit_allowance() then');
  execute definition;
end $$;
