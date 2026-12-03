-- Native onboarding and verified, developer-provisioned creator ownership.
create table public.cl_onboarding (
  user_id uuid primary key references auth.users(id) on delete cascade default auth.uid(),
  birthday date,
  gender text check (gender in ('Woman','Man','Non-binary','Prefer not to say')),
  marketing boolean not null default false,
  terms_version text,
  artists text[] not null default '{}',
  sounds text[] not null default '{}',
  notification_status text not null default 'undetermined',
  step text not null default 'birthday',
  completed_at timestamptz,
  check (birthday is null or birthday >= date '1900-01-01'),
  check (cardinality(artists) <= 100 and cardinality(sounds) <= 20)
);
alter table public.cl_onboarding enable row level security;
create policy own_onboarding on public.cl_onboarding for all to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
revoke all on public.cl_onboarding from anon, authenticated;
grant select on public.cl_onboarding to authenticated;
grant insert(user_id,birthday,gender,marketing,terms_version,artists,sounds,notification_status,step), update(birthday,gender,marketing,terms_version,artists,sounds,notification_status,step) on public.cl_onboarding to authenticated;
grant all on public.cl_onboarding to service_role;

create table public.cl_push_devices (
  token text primary key check(length(token) between 10 and 250),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  platform text not null check(platform in ('ios','android')),
  updated_at timestamptz not null default now()
);
alter table public.cl_push_devices enable row level security;
create policy own_push_device on public.cl_push_devices for all to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
revoke all on public.cl_push_devices from anon, authenticated;
grant select, insert, update, delete on public.cl_push_devices to authenticated;
grant all on public.cl_push_devices to service_role;

create table public.cl_creator_owners (
  user_id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique references public.sf_creators(username) on delete cascade,
  claimed_at timestamptz not null default now()
);
create table public.cl_creator_invites (
  username text primary key references public.sf_creators(username) on delete cascade,
  recipient_hash text not null unique,
  code_hash text not null,
  expires_at timestamptz not null,
  attempts integer not null default 0,
  created_at timestamptz not null default now()
);
alter table public.cl_creator_owners enable row level security;
alter table public.cl_creator_invites enable row level security;
revoke all on public.cl_creator_owners, public.cl_creator_invites from public, anon, authenticated;
grant all on public.cl_creator_owners, public.cl_creator_invites to service_role;
create function public.cl_revoke_creator_sessions() returns trigger language plpgsql security definer set search_path=public as $$
begin delete from sf_credentials where username=old.username; return old; end $$;
revoke all on function public.cl_revoke_creator_sessions() from public,anon,authenticated;
create trigger creator_owner_removed after delete on public.cl_creator_owners for each row execute function public.cl_revoke_creator_sessions();

-- Service-only: recipient identity comes from /auth/v1/user, never the request body.
create function public.cl_creator_access(action text, payload jsonb) returns jsonb
language plpgsql set search_path=public as $$
declare inv cl_creator_invites; owner_name text; uid uuid; expiry timestamptz;
begin
  if action='issue' then
    if not exists(select 1 from sf_creators where username=payload->>'username' and not deleting)
      then raise exception 'Creator not found'; end if;
    if exists(select 1 from cl_creator_owners where username=payload->>'username')
      then raise exception 'Revoke existing creator access before issuing a new code'; end if;
    delete from cl_creator_invites where username=payload->>'username' or recipient_hash=payload->>'recipientHash';
    insert into cl_creator_invites(username,recipient_hash,code_hash,expires_at)
      values(payload->>'username',payload->>'recipientHash',payload->>'codeHash',now()+interval '24 hours');
    return jsonb_build_object('expiresAt',now()+interval '24 hours');
  elsif action='claim' then
    uid := (payload->>'userId')::uuid;
    -- Serialize simultaneous claims; a code can grant exactly one ownership link.
    select * into inv from cl_creator_invites where recipient_hash=payload->>'recipientHash' for update;
    if not found or inv.expires_at<=now() or inv.attempts>=5 then return null; end if;
    update cl_creator_invites set attempts=attempts+1 where username=inv.username;
    if inv.code_hash<>payload->>'codeHash' then return null; end if;
    if exists(select 1 from cl_creator_owners where user_id=uid or username=inv.username) then return null; end if;
    if not exists(select 1 from sf_creators where username=inv.username and not deleting) then return null; end if;
    insert into cl_creator_owners(user_id,username) values(uid,inv.username);
    delete from cl_creator_invites where username=inv.username;
    return jsonb_build_object('username',inv.username);
  elsif action='session' then
    uid := (payload->>'userId')::uuid;
    select o.username into owner_name from cl_creator_owners o join sf_creators c using(username) where o.user_id=uid and not c.deleting;
    if not found then return null; end if;
    expiry := now()+interval '30 days';
    delete from sf_credentials where username=owner_name and expires_at<=now();
    insert into sf_credentials(secret_hash,username,kind,expires_at) values(payload->>'sessionHash',owner_name,'session',expiry);
    return jsonb_build_object('username',owner_name,'expiresAt',extract(epoch from expiry)*1000);
  elsif action='revoke' then
    delete from cl_creator_invites where username=payload->>'username';
    delete from cl_creator_owners where username=payload->>'username';
    delete from sf_credentials where username=payload->>'username';
    return jsonb_build_object('ok',true);
  end if;
  raise exception 'Unknown creator action';
end $$;
revoke all on function public.cl_creator_access(text,jsonb) from public,anon,authenticated;
grant execute on function public.cl_creator_access(text,jsonb) to service_role;

-- Complete the account and seed its real library in one transaction.
create function public.cl_complete_onboarding(details jsonb) returns jsonb
language plpgsql security definer set search_path=public as $$
declare uid uuid:=auth.uid(); dob date; artist_names text[]; sound_names text[]; mix_id uuid; track_keys text[]; display text;
begin
  if uid is null or not exists(select 1 from auth.users where id=uid and email_confirmed_at is not null) then raise exception 'Verify your email before continuing'; end if;
  perform pg_advisory_xact_lock(hashtextextended(uid::text,0));
  if exists(select 1 from cl_onboarding where user_id=uid and completed_at is not null) then return jsonb_build_object('ok',true); end if;
  dob := (details->>'birthday')::date;
  if dob is null or dob<date '1900-01-01' or dob>current_date-interval '13 years' then raise exception 'You must be at least 13 to use Coverlane'; end if;
  display := trim(details->>'name');
  if display is null or length(display) not between 1 and 80 or details->>'termsVersion'<>'2026-11-30' then raise exception 'Enter your name and accept the terms'; end if;
  select array_agg(distinct x) into artist_names from jsonb_array_elements_text(details->'artists') x
    where exists(select 1 from sf_creators c where c.username=x and not c.deleting and not coalesce((c.data->>'reviewOnly')::boolean,false));
  if coalesce(cardinality(artist_names),0)<3 or cardinality(artist_names)>100 then raise exception 'Choose at least 3 available artists'; end if;
  select coalesce(array_agg(distinct x),'{}') into sound_names from jsonb_array_elements_text(coalesce(details->'sounds','[]')) x
    where x in ('acoustic','electric','pop','indie','rnb','remixes','chill','rock','piano');
  insert into cl_profiles(user_id,display_name) values(uid,display) on conflict(user_id) do update set display_name=excluded.display_name;
  insert into cl_follows(user_id,username) select uid,unnest(artist_names) on conflict do nothing;
  select coalesce(array_agg(k),'{}') into track_keys from (
    select c.username||'/'||(t.value->>'id') k, row_number() over(partition by c.username order by coalesce((t.value->>'likeCount')::bigint,0) desc) rank
    from sf_creators c cross join lateral jsonb_array_elements(c.data->'tracks') t
    where c.username=any(artist_names) and coalesce((t.value->>'likeCount')::bigint,0)>=1000
      and coalesce(t.value#>>'{publication,status}','published')='published' and coalesce(t.value->>'audio','')<>''
  ) songs where rank<=15;
  insert into cl_playlists(user_id,name,track_ids) values(uid,'Your first mix',track_keys) returning id into mix_id;
  insert into cl_onboarding(user_id,birthday,gender,marketing,terms_version,artists,sounds,notification_status,step,completed_at)
    values(uid,dob,details->>'gender',coalesce((details->>'marketing')::boolean,false),'2026-11-30',artist_names,sound_names,coalesce(details->>'notificationStatus','undetermined'),'complete',now())
    on conflict(user_id) do update set birthday=excluded.birthday,gender=excluded.gender,marketing=excluded.marketing,terms_version=excluded.terms_version,artists=excluded.artists,sounds=excluded.sounds,notification_status=excluded.notification_status,step='complete',completed_at=now();
  return jsonb_build_object('ok',true,'playlistId',mix_id);
end $$;
revoke all on function public.cl_complete_onboarding(jsonb) from public,anon;
grant execute on function public.cl_complete_onboarding(jsonb) to authenticated;
