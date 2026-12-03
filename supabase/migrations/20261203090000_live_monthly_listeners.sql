-- Reuse the mobile counter: one listener per creator, active within 30 days.
-- Browser aliases merge a guest's listens into a subsequently verified account.
create table public.cl_web_listener_aliases (
  visitor_hash text primary key check(visitor_hash ~ '^[a-f0-9]{64}$'),
  listener_hash text not null check(listener_hash ~ '^[a-f0-9]{64}$'),
  seen_at timestamptz not null default now()
);
alter table public.cl_web_listener_aliases enable row level security;
revoke all on public.cl_web_listener_aliases from public,anon,authenticated;
grant all on public.cl_web_listener_aliases to service_role;
create index cl_web_listener_aliases_expiry on public.cl_web_listener_aliases(seen_at);
create index if not exists sf_listeners_identity on public.sf_listeners(listener_hash);
create index if not exists sf_listeners_recent on public.sf_listeners(username,played_at);

create or replace function public.cl_web_listener_count(creator text) returns jsonb
language sql security invoker set search_path=public,pg_temp as $$
  select jsonb_build_object('monthlyListeners',
    (select count(*) from sf_listeners l where l.username=c.username and l.played_at>now()-interval '30 days'),
    'observedAt',statement_timestamp())
  from sf_creators c where c.username=creator and not c.deleting
    and coalesce(c.data->>'reviewOnly','false')<>'true';
$$;

create or replace function public.cl_record_web_listener(creator text, song text, visitor_hash text, account_hash text default null) returns jsonb
language plpgsql security invoker set search_path=public,pg_temp as $$
declare profile jsonb; identity_hash text;
begin
  if visitor_hash is null or visitor_hash !~ '^[a-f0-9]{64}$'
    or (account_hash is not null and account_hash !~ '^[a-f0-9]{64}$') then
    raise exception 'Invalid listener' using errcode='22023';
  end if;
  select c.data into profile from sf_creators c where c.username=creator
    and not c.deleting and coalesce(c.data->>'reviewOnly','false')<>'true' for share;
  if profile is null or not exists(select 1 from jsonb_array_elements(profile->'tracks') t
    where t->>'id'=song and t->'publication'->>'status'='published' and t->>'audio' is not null
      and cl_engagement_eligible(creator,t) and cl_duration_eligible(t)) then return null; end if;

  -- Serialize a browser's guest/login requests so an in-flight guest listen
  -- cannot recreate a second row after the account merge.
  perform pg_advisory_xact_lock(hashtextextended(visitor_hash,9357));
  if account_hash is not null then
    insert into sf_listeners(username,listener_hash,played_at)
      select l.username,account_hash,l.played_at from sf_listeners l
      where l.listener_hash=visitor_hash and l.played_at>now()-interval '30 days' order by l.username
      on conflict(username,listener_hash) do update set played_at=greatest(sf_listeners.played_at,excluded.played_at);
    delete from sf_listeners l where l.listener_hash=visitor_hash;
    insert into cl_web_listener_aliases as a values(visitor_hash,account_hash,now())
      on conflict on constraint cl_web_listener_aliases_pkey do update set listener_hash=excluded.listener_hash,seen_at=now();
    identity_hash=account_hash;
  else
    select a.listener_hash into identity_hash from cl_web_listener_aliases a
      where a.visitor_hash=cl_record_web_listener.visitor_hash and a.seen_at>now()-interval '30 days';
    if identity_hash is not null then
      update cl_web_listener_aliases a set seen_at=now() where a.visitor_hash=cl_record_web_listener.visitor_hash;
    end if;
    identity_hash=coalesce(identity_hash,visitor_hash);
  end if;
  insert into sf_listeners(username,listener_hash,played_at) values(creator,identity_hash,now())
    on conflict(username,listener_hash) do update set played_at=now();
  return cl_web_listener_count(creator);
end $$;
revoke all on function public.cl_web_listener_count(text),public.cl_record_web_listener(text,text,text,text) from public,anon,authenticated;
grant execute on function public.cl_web_listener_count(text),public.cl_record_web_listener(text,text,text,text) to service_role;
select cron.schedule('coverlane-listener-alias-retention','19 * * * *',
  $$delete from public.cl_web_listener_aliases where seen_at<now()-interval '30 days'$$);
