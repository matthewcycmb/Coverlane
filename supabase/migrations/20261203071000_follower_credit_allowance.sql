-- An explicitly approved, one-time provider top-up must not silently become a
-- larger recurring budget next month. Default limits and Reel budgets stay put.
alter table public.cl_follower_refresh
  add column additional_credit_usd numeric not null default 0 check(additional_credit_usd between 0 and 5),
  add column additional_credit_expires_at timestamptz,
  add column additional_credit_authorized_at timestamptz;

create function public.cl_follower_credit_allowance() returns numeric
language sql stable set search_path=public,pg_temp as $$
  select case when additional_credit_authorized_at<=now() and additional_credit_expires_at>now()
    then additional_credit_usd else 0 end from cl_follower_refresh where id
$$;
revoke all on function public.cl_follower_credit_allowance() from public,anon,authenticated;
grant execute on function public.cl_follower_credit_allowance() to service_role;

do $$
declare definition text;
begin
  select pg_get_functiondef('public.cl_follower_api(text,jsonb)'::regprocedure) into definition;
  if position('usage+amount>cfg.free_credit_ceiling then' in definition)=0
    or position('spent+amount>budget then' in definition)=0 then
    raise exception 'Follower budget definition changed; review before applying allowance';
  end if;
  definition=replace(definition,'usage+amount>cfg.free_credit_ceiling then',
    'usage+amount>cfg.free_credit_ceiling+cl_follower_credit_allowance() then');
  definition=replace(definition,'spent+amount>budget then',
    'spent+amount>budget+cl_follower_credit_allowance() then');
  execute definition;
end $$;
