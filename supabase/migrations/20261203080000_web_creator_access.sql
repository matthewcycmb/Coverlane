-- Verified listener accounts can manage explicitly assigned creator profiles.
-- All tables/RPCs are service-only; the Edge function verifies the caller JWT.
create table public.cl_creator_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create table public.cl_creator_grants (
  username text not null references public.sf_creators(username) on delete cascade,
  email text not null check (email = lower(trim(email)) and length(email) <= 254),
  user_id uuid references auth.users(id) on delete set null,
  claimed_at timestamptz,
  granted_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (username, email)
);
create index cl_creator_grants_user_idx on public.cl_creator_grants(user_id);
create index cl_creator_grants_email_idx on public.cl_creator_grants(email) where claimed_at is null;
create table public.cl_creator_audit (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users(id) on delete set null,
  username text not null,
  action text not null,
  recipient text,
  created_at timestamptz not null default now()
);
alter table public.cl_creator_admins enable row level security;
alter table public.cl_creator_grants enable row level security;
alter table public.cl_creator_audit enable row level security;
revoke all on public.cl_creator_admins, public.cl_creator_grants, public.cl_creator_audit from public, anon, authenticated;
grant all on public.cl_creator_admins, public.cl_creator_grants, public.cl_creator_audit to service_role;
grant usage, select on sequence public.cl_creator_audit_id_seq to service_role;

create or replace function public.cl_web_creator_access(caller uuid, operation text, target text default null, input jsonb default '{}') returns jsonb
language plpgsql set search_path = public, pg_temp as $$
declare mail text; is_admin boolean; recipient text; account uuid; result jsonb; p jsonb;
begin
  select lower(email) into mail from auth.users where id=caller and email_confirmed_at is not null and deleted_at is null;
  if mail is null then raise exception 'Verify your email before using creator access.' using errcode='42501'; end if;
  select exists(select 1 from cl_creator_admins where user_id=caller) into is_admin;
  -- A grant binds once. Deleting an account never silently grants a replacement account access.
  update cl_creator_grants set user_id=caller, claimed_at=now() where email=mail and user_id is null and claimed_at is null;
  if operation='me' then
    select coalesce(jsonb_agg(jsonb_build_object('username',c.username,'name',coalesce(c.data->'overrides'->>'name',c.data->>'name',c.username)) order by c.username),'[]') into result
      from sf_creators c where not c.deleting and (is_admin or exists(select 1 from cl_creator_grants g where g.username=c.username and g.user_id=caller) or exists(select 1 from cl_creator_owners o where o.username=c.username and o.user_id=caller));
    return jsonb_build_object('isAdmin',is_admin,'creators',result);
  end if;
  if operation in ('grants','grant','revoke') then
    if not is_admin then raise exception 'Only the Coverlane administrator can manage creator access.' using errcode='42501'; end if;
    if operation='grants' then
      select coalesce(jsonb_agg(jsonb_build_object('username',g.username,'email',g.email,'claimed',g.user_id is not null,'createdAt',g.created_at) order by g.created_at desc),'[]') into result from cl_creator_grants g;
      return result;
    end if;
    recipient=lower(trim(input->>'email'));
    if recipient is null or length(recipient)>254 or recipient !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then raise exception 'Enter a valid account email.' using errcode='22023'; end if;
    if not exists(select 1 from sf_creators where username=target and not deleting) then raise exception 'Creator not found.' using errcode='22023'; end if;
    if operation='grant' then
      select id into account from auth.users where lower(email)=recipient and email_confirmed_at is not null and deleted_at is null limit 1;
      insert into cl_creator_grants(username,email,user_id,claimed_at,granted_by) values(target,recipient,account,case when account is not null then now() end,caller)
        on conflict(username,email) do update set user_id=excluded.user_id,claimed_at=excluded.claimed_at,granted_by=caller,created_at=now();
    else
      delete from cl_creator_grants where username=target and email=recipient;
      -- Revoke older native ownership too if this same recipient had claimed it.
      delete from cl_creator_owners o using auth.users u where o.user_id=u.id and o.username=target and lower(u.email)=recipient;
    end if;
    insert into cl_creator_audit(actor_id,username,action,recipient) values(caller,target,operation,recipient);
    return jsonb_build_object('ok',true);
  end if;
  -- Hold the authorization row throughout each mutation. Revoke cannot race an edit.
  if is_admin then
    perform 1 from cl_creator_admins where user_id=caller for share;
    if not found then raise exception 'Access revoked.' using errcode='42501'; end if;
  else
    perform 1 from cl_creator_grants where username=target and user_id=caller for share;
    if not found then
      perform 1 from cl_creator_owners where username=target and user_id=caller for share;
      if not found then raise exception 'You do not have access to this creator.' using errcode='42501'; end if;
    end if;
  end if;
  if not exists(select 1 from sf_creators where username=target and not deleting) then raise exception 'Creator not found.' using errcode='22023'; end if;
  if operation='catalog' then return sf_api('catalog',target); end if;
  if operation in ('profile','track','playlists') then
    result=sf_api(operation,target,input);
  elsif operation='track-details' then
    select data into p from sf_creators where username=target for update;
    if not exists(select 1 from jsonb_array_elements(p->'tracks') t where t->>'id'=input->>'trackId' and t->'publication'->>'status'<>'deleted') then raise exception 'Song not found.' using errcode='22023'; end if;
    if length(trim(input->>'title')) not between 1 and 200 then raise exception 'Use a song name between 1 and 200 characters.' using errcode='22023'; end if;
    update sf_creators set data=jsonb_set(p,'{trackEdits}',coalesce(p->'trackEdits','{}') || jsonb_build_object(input->>'trackId',(coalesce(p->'trackEdits'->(input->>'trackId'),'{}') || (input - 'trackId')))) || jsonb_build_object('updatedAt',now()) where username=target;
    result='true';
  else raise exception 'Operation not allowed.' using errcode='42501';
  end if;
  insert into cl_creator_audit(actor_id,username,action) values(caller,target,operation);
  return result;
end;
$$;
revoke all on function public.cl_web_creator_access(uuid,text,text,jsonb) from public, anon, authenticated;
grant execute on function public.cl_web_creator_access(uuid,text,text,jsonb) to service_role;

-- Preserve song edits even if future imports explicitly supply an empty edits object.
do $$ declare definition text; expected text = $s$'creatorPlaylists',coalesce(old->'creatorPlaylists','[]')$s$;
begin
  select pg_get_functiondef('public.sf_api(text,text,jsonb)'::regprocedure) into definition;
  if position(expected in definition)=0 then raise exception 'Unexpected sf_api import implementation'; end if;
  execute replace(definition,expected,expected || $s$,'trackEdits',coalesce(old->'trackEdits','{}')$s$);
end $$;

-- Look up owner artwork without scanning/sending the full catalog. Publication
-- and deletion are still checked by mayReadMedia before signing any asset.
create or replace function public.sf_media_candidates(asset text, owner_name text default null)
returns jsonb language sql stable set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'username',c.username,'deleting',c.deleting,'reviewOnly',c.data->'reviewOnly',
    'avatar',c.data->'avatar','banner',c.data->'banner','overrides',c.data->'overrides',
    'creatorPlaylists',coalesce(c.data->'creatorPlaylists','[]'),
    'tracks',coalesce((select jsonb_agg(jsonb_build_object(
      'id',t->'id','audio',t->'audio','video',t->'video',
      'artwork',coalesce(c.data->'trackEdits'->(t->>'id')->'artwork',t->'artwork'),
      'duration',t->'duration','creatorUsername',c.username,'rankingMetric',t->'rankingMetric',
      'viewCount',t->'viewCount','likeCount',t->'likeCount','publication',t->'publication'
    )) from jsonb_array_elements(coalesce(c.data->'tracks','[]')) t
      where asset in (t->>'audio',t->>'video',t->>'artwork',c.data->'trackEdits'->(t->>'id')->>'artwork')),'[]')
  )),'[]') from sf_creators c where c.username=owner_name
    or asset in (c.data->>'avatar',c.data->>'banner',c.data->'overrides'->>'avatar',c.data->'overrides'->>'banner',c.data->'overrides'->>'playlistCover')
    or c.data @> jsonb_build_object('creatorPlaylists',jsonb_build_array(jsonb_build_object('cover',asset)))
    or exists(select 1 from jsonb_each(coalesce(c.data->'trackEdits','{}')) e where e.value->>'artwork'=asset)
    or c.data @> jsonb_build_object('tracks',jsonb_build_array(jsonb_build_object('audio',asset)))
    or c.data @> jsonb_build_object('tracks',jsonb_build_array(jsonb_build_object('video',asset)))
    or c.data @> jsonb_build_object('tracks',jsonb_build_array(jsonb_build_object('artwork',asset)));
$$;
revoke all on function public.sf_media_candidates(text,text) from public,anon,authenticated;
grant execute on function public.sf_media_candidates(text,text) to service_role;
