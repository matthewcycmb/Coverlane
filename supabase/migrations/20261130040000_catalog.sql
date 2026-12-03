-- The public mobile client talks to the Edge API. Tables/RPCs are service-only;
-- creator identities are resolved from hashed, expiring sessions in that API.
create table public.sf_creators (
  username text primary key check (username ~ '^[a-zA-Z0-9._]{1,30}$'),
  data jsonb not null,
  deleting boolean not null default false
);
create table public.sf_credentials (
  secret_hash text primary key,
  username text not null references public.sf_creators on delete cascade,
  kind text not null check (kind in ('invite','session')),
  expires_at timestamptz not null
);
create table public.sf_listeners (
  username text not null references public.sf_creators on delete cascade,
  listener_hash text not null,
  played_at timestamptz not null default now(),
  primary key (username, listener_hash)
);
create table public.sf_limits (key text primary key, count integer not null, expires_at timestamptz not null);
create table public.sf_deleted_creators (username_hash text primary key);
create table public.sf_reports (
  id uuid primary key default gen_random_uuid(),
  username text not null, track_id text, reason text not null,
  created_at timestamptz not null default now(), resolved_at timestamptz
);
alter table public.sf_creators enable row level security;
alter table public.sf_credentials enable row level security;
alter table public.sf_listeners enable row level security;
alter table public.sf_limits enable row level security;
alter table public.sf_deleted_creators enable row level security;
alter table public.sf_reports enable row level security;
revoke all on public.sf_creators, public.sf_credentials, public.sf_listeners, public.sf_limits, public.sf_deleted_creators, public.sf_reports from anon, authenticated;
grant all on public.sf_creators, public.sf_credentials, public.sf_listeners, public.sf_limits, public.sf_deleted_creators, public.sf_reports to service_role;

create function public.sf_api(action text, actor text default null, payload jsonb default '{}') returns jsonb
language plpgsql set search_path = public, pg_temp as $$
declare p jsonb; old jsonb; credential record; deleted boolean; n integer; result jsonb; ts timestamptz;
begin
  if action = 'catalog' then
    select coalesce(jsonb_agg(data || jsonb_build_object('deleting', deleting, 'monthlyListeners',
      (select count(*) from sf_listeners l where l.username=c.username and l.played_at>now()-interval '30 days'))), '[]')
      into result from sf_creators c where actor is null or username=actor;
    return result;
  elsif action = 'session' then
    select c.username, c.expires_at, p.deleting into credential from sf_credentials c join sf_creators p using(username)
      where secret_hash=payload->>'hash' and kind='session' and expires_at>now();
    if not found then return null; end if;
    return jsonb_build_object('username',credential.username,'expiresAt',extract(epoch from credential.expires_at)*1000,'deleting',credential.deleting);
  elsif action = 'limit' then
    delete from sf_limits where expires_at<now();
    insert into sf_limits values(payload->>'key',1,now()+make_interval(secs => (payload->>'seconds')::int))
      on conflict(key) do update set count=sf_limits.count+1 returning count into n;
    return to_jsonb(n <= (payload->>'max')::int);
  elsif action = 'claim' then
    delete from sf_credentials where secret_hash=payload->>'inviteHash' and kind='invite' and expires_at>now()
      and exists(select 1 from sf_creators c where c.username=sf_credentials.username and not c.deleting)
      returning * into credential;
    if not found then return null; end if;
    ts=now()+interval '30 days';
    insert into sf_credentials values(payload->>'sessionHash',credential.username,'session',ts);
    return jsonb_build_object('username',credential.username,'expiresAt',extract(epoch from ts)*1000);
  elsif action = 'logout' then
    delete from sf_credentials where secret_hash=payload->>'hash' and kind='session'; return 'true';
  elsif action = 'report' then
    insert into sf_reports(username,track_id,reason) values(payload->>'username',payload->>'trackId',payload->>'reason'); return 'true';
  elsif action = 'import' then
    if exists(select 1 from sf_deleted_creators where username_hash=encode(sha256(convert_to(actor,'UTF8')),'hex')) then
      raise exception 'Creator opted out of Songify' using errcode='P0001';
    end if;
    insert into sf_creators(username,data) values(actor,payload) on conflict(username) do nothing;
    select data,deleting into old,deleted from sf_creators where username=actor for update;
    if deleted then raise exception 'Creator deletion is in progress'; end if;
    -- Retain owner profile edits and explicit publication decisions across syncs.
    p=payload || jsonb_build_object('overrides',coalesce(old->'overrides','{}'));
    select coalesce(jsonb_agg(case when previous.value->'publication' ? 'reviewedAt'
      then incoming.value || jsonb_build_object('publication',previous.value->'publication') else incoming.value end),'[]') into result
      from jsonb_array_elements(payload->'tracks') incoming
      left join lateral (select value from jsonb_array_elements(old->'tracks') where value->>'id'=incoming.value->>'id' limit 1) previous on true;
    update sf_creators set data=p || jsonb_build_object('tracks',result) where username=actor;
    return 'true';
  end if;

  select data,deleting into p,deleted from sf_creators where username=actor for update;
  if not found then raise exception 'Creator not found'; end if;
  if deleted and action not in ('delete-start','delete-finish') then raise exception 'Creator deletion is in progress'; end if;
  if action = 'listen' then
    if not exists(select 1 from jsonb_array_elements(p->'tracks') t where t->>'id'=payload->>'trackId' and t->'publication'->>'status'='published') then raise exception 'Track not found'; end if;
    delete from sf_listeners where played_at<now()-interval '30 days';
    insert into sf_listeners values(actor,payload->>'listenerHash',now()) on conflict(username,listener_hash) do update set played_at=now();
    select count(*) into n from sf_listeners where username=actor and played_at>now()-interval '30 days';
    return jsonb_build_object('monthlyListeners',n);
  elsif action = 'invite' then
    delete from sf_credentials where username=actor and kind='invite';
    ts=now()+interval '7 days';
    insert into sf_credentials values(payload->>'hash',actor,'invite',ts);
    return jsonb_build_object('username',actor,'expiresAt',extract(epoch from ts)*1000);
  elsif action = 'revoke' then
    delete from sf_credentials where username=actor; return 'true';
  elsif action = 'profile' then
    update sf_creators set data=p || jsonb_build_object('overrides',coalesce(p->'overrides','{}') || payload,'updatedAt',now()) where username=actor;
  elsif action = 'track' then
    if not exists(select 1 from jsonb_array_elements(p->'tracks') t where t->>'id'=payload->>'trackId') then raise exception 'Track not found'; end if;
    select jsonb_agg(case when value->>'id'=payload->>'trackId' then value || jsonb_build_object('publication',coalesce(value->'publication','{}') || jsonb_build_object('status',payload->>'status','reviewedAt',now(),'reviewedBy',actor)) else value end) into result from jsonb_array_elements(p->'tracks');
    update sf_creators set data=p || jsonb_build_object('tracks',result,'updatedAt',now()) where username=actor;
  elsif action = 'delete-start' then
    update sf_creators set deleting=true where username=actor;
    delete from sf_credentials where username=actor and kind='invite';
    return p;
  elsif action = 'delete-finish' then
    insert into sf_deleted_creators values(encode(sha256(convert_to(actor,'UTF8')),'hex')) on conflict do nothing;
    delete from sf_creators where username=actor;
    delete from sf_reports where username=actor;
    return 'true';
  else raise exception 'Unknown operation';
  end if;
  select data || jsonb_build_object('monthlyListeners',(select count(*) from sf_listeners where username=actor and played_at>now()-interval '30 days')) into result from sf_creators where username=actor;
  return result;
end;
$$;
revoke all on function public.sf_api(text,text,jsonb) from public, anon, authenticated;
grant execute on function public.sf_api(text,text,jsonb) to service_role;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('songify-media','songify-media',false,52428800,array['audio/mp4','video/mp4','image/jpeg','image/png','image/webp'])
on conflict(id) do nothing;

-- Also prune inactive creators' listener records; request-driven cleanup alone
-- would otherwise retain those identifiers indefinitely.
create extension if not exists pg_cron;
select cron.schedule('songify-retention','17 * * * *', $$
  delete from public.sf_listeners where played_at < now()-interval '30 days';
  delete from public.sf_credentials where expires_at < now();
  delete from public.sf_limits where expires_at < now();
  delete from public.sf_reports where resolved_at < now()-interval '90 days';
$$);
