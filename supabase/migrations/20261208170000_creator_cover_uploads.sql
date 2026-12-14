-- Direct creator uploads have their own queue and provenance. Instagram import
-- rules and its schedule are unchanged. Only verified creator owners can enqueue.
create table public.cl_cover_uploads (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  username text not null references public.sf_creators(username) on delete cascade,
  title text not null check(length(title) between 1 and 200),
  original_artist text not null check(length(original_artist) between 1 and 200),
  video_bytes bigint not null check(video_bytes between 1 and 262144000),
  image_bytes bigint not null check(image_bytes between 1 and 10485760),
  video_type text not null check(video_type in ('video/mp4','video/quicktime','video/webm')),
  image_type text not null check(image_type in ('image/jpeg','image/png','image/webp')),
  status text not null default 'uploading' check(status in ('uploading','queued','processing','published','failed','cancelled')),
  attempts integer not null default 0,
  lease uuid,
  lease_until timestamptz,
  next_attempt_at timestamptz not null default now(),
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz,
  seen_at timestamptz,
  cleaned_at timestamptz,
  rights_confirmed_at timestamptz not null default now()
);
create index cl_cover_uploads_due on public.cl_cover_uploads(status,next_attempt_at);
create index cl_cover_uploads_owner on public.cl_cover_uploads(user_id,created_at desc);
create table public.cl_cover_devices (
  token text primary key check(length(token) between 20 and 250),
  user_id uuid not null references auth.users(id) on delete cascade,
  updated_at timestamptz not null default now()
);
create table public.cl_cover_push (
  upload_id uuid not null references public.cl_cover_uploads(id) on delete cascade,
  token text not null references public.cl_cover_devices(token) on delete cascade,
  status text not null default 'pending' check(status in ('pending','sending','ticket','done','failed')),
  attempts integer not null default 0,
  next_attempt_at timestamptz not null default now(),
  ticket_id text,
  error text,
  primary key(upload_id,token)
);
alter table public.cl_cover_uploads enable row level security;
alter table public.cl_cover_devices enable row level security;
alter table public.cl_cover_push enable row level security;
revoke all on public.cl_cover_uploads,public.cl_cover_devices,public.cl_cover_push from public,anon,authenticated;
grant all on public.cl_cover_uploads,public.cl_cover_devices,public.cl_cover_push to service_role;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('coverlane-uploads','coverlane-uploads',false,262144000,array['video/mp4','video/quicktime','video/webm','image/jpeg','image/png','image/webp']);
-- The client can create two immutable objects only while its job is uploading.
create function public.cl_cover_object_allowed(object_name text) returns boolean
language sql stable security definer set search_path=public,pg_temp as $$
  select exists(select 1 from cl_cover_uploads j where j.user_id=auth.uid()
    and j.status='uploading' and j.created_at>now()-interval '24 hours'
    and object_name in (j.user_id||'/'||j.id||'/video',j.user_id||'/'||j.id||'/image'));
$$;
revoke all on function public.cl_cover_object_allowed(text) from public,anon;
grant execute on function public.cl_cover_object_allowed(text) to authenticated;
create policy cover_upload_insert on storage.objects for insert to authenticated
  with check(bucket_id='coverlane-uploads' and public.cl_cover_object_allowed(name));
create policy cover_upload_select on storage.objects for select to authenticated
  using(bucket_id='coverlane-uploads' and public.cl_cover_object_allowed(name));

-- Server-minted IDs and canonical ownership distinguish uploads from imported
-- Reels. Neither the listener APIs nor creator edit APIs accept these fields.
create function public.cl_is_cover_upload(owner_name text, track jsonb) returns boolean
language sql immutable set search_path=public,pg_temp as $$
  select coalesce(track->>'source'='upload' and track->>'creatorUsername'=owner_name
    and track->>'uploadId' ~ '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
    and track->>'id'='upload-'||replace(track->>'uploadId','-',''),false);
$$;
alter function public.cl_engagement_eligible(text,jsonb) rename to cl_instagram_engagement_eligible;
create function public.cl_engagement_eligible(owner_name text,track jsonb) returns boolean
language sql immutable set search_path=public,pg_temp as $$
  select cl_is_cover_upload(owner_name,track) or cl_instagram_engagement_eligible(owner_name,track);
$$;
alter function public.cl_duration_eligible(text,jsonb) rename to cl_instagram_duration_eligible;
create function public.cl_duration_eligible(owner_name text,track jsonb) returns boolean
language sql immutable set search_path=public,pg_temp as $$
  select case when cl_is_cover_upload(owner_name,track) then
    case when jsonb_typeof(track->'duration')='number' then (track->>'duration')::numeric>0 and (track->>'duration')::numeric<=600 else false end
  else cl_instagram_duration_eligible(owner_name,track) end;
$$;
revoke all on function public.cl_is_cover_upload(text,jsonb),public.cl_engagement_eligible(text,jsonb),public.cl_duration_eligible(text,jsonb) from public,anon,authenticated;
grant execute on function public.cl_is_cover_upload(text,jsonb),public.cl_engagement_eligible(text,jsonb),public.cl_duration_eligible(text,jsonb) to service_role;
-- The media authorization projection must retain upload provenance.
do $$ declare definition text; marker text=$m$'duration',t->'duration'$m$; begin
  definition=pg_get_functiondef('public.sf_media_candidates(text,text)'::regprocedure);
  if strpos(definition,marker)=0 then raise exception 'Review media upload projection'; end if;
  execute replace(definition,marker,$m$'source',t->'source','uploadId',t->'uploadId','duration',t->'duration'$m$);
end $$;

create function public.cl_cover_upload_api(caller uuid,operation text,input jsonb default '{}') returns jsonb
language plpgsql set search_path=public,pg_temp as $$
declare j cl_cover_uploads; result jsonb; prefix text; item record; target text;
begin
  if not exists(select 1 from auth.users where id=caller and email_confirmed_at is not null and deleted_at is null) then
    raise exception 'Sign in to your verified account.' using errcode='42501'; end if;
  if operation='device' then
    if input->>'token' !~ '^(ExponentPushToken|ExpoPushToken)\[[A-Za-z0-9_-]+\]$' then raise exception 'Invalid notification token.' using errcode='22023'; end if;
    insert into cl_cover_devices(token,user_id) values(input->>'token',caller)
      on conflict(token) do update set user_id=caller,updated_at=now();
    return 'true';
  elsif operation='unregister' then
    delete from cl_cover_devices where token=input->>'token' and user_id=caller; return 'true';
  elsif operation='list' then
    select coalesce(jsonb_agg(to_jsonb(q)-'lease'-'lease_until'),'[]') into result from
      (select * from cl_cover_uploads where user_id=caller order by created_at desc limit 100) q;
    return result;
  elsif operation='create' then
    target=input->>'username'; perform cl_web_creator_access(caller,'catalog',target);
    -- Serialize quotas and idempotency for the same account.
    perform pg_advisory_xact_lock(hashtextextended(caller::text,81));
    select * into j from cl_cover_uploads where id=(input->>'id')::uuid;
    if found then
      if j.user_id<>caller or j.username<>target then raise exception 'Upload belongs to another account.' using errcode='42501'; end if;
      return to_jsonb(j)-'lease'-'lease_until';
    end if;
    if (input->>'id') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
      or input->>'rightsConfirmed' is distinct from 'true' then raise exception 'Confirm permission to upload this recording.' using errcode='22023'; end if;
    if (select count(*) from cl_cover_uploads where user_id=caller and created_at>now()-interval '24 hours')>=10 then
      raise exception 'You can upload up to 10 covers each day. Try again tomorrow.' using errcode='22023'; end if;
    if (select count(*) from cl_cover_uploads where user_id=caller and status in ('uploading','queued','processing') and created_at>now()-interval '24 hours')>=2 then
      raise exception 'Finish or cancel an existing upload first.' using errcode='22023'; end if;
    insert into cl_cover_uploads(id,user_id,username,title,original_artist,video_bytes,image_bytes,video_type,image_type)
      values((input->>'id')::uuid,caller,target,trim(input->>'title'),trim(input->>'originalArtist'),
        (input->>'videoBytes')::bigint,(input->>'imageBytes')::bigint,input->>'videoType',input->>'imageType') returning * into j;
    return to_jsonb(j)-'lease'-'lease_until';
  end if;
  select * into j from cl_cover_uploads where id=(input->>'id')::uuid and user_id=caller for update;
  if not found then raise exception 'Upload not found.' using errcode='42501'; end if;
  if operation='seen' then update cl_cover_uploads set seen_at=now() where id=j.id; return 'true'; end if;
  if operation='cancel' and j.status in ('uploading','queued','failed') then
    update cl_cover_uploads set status='cancelled',updated_at=now() where id=j.id; return 'true'; end if;
  perform cl_web_creator_access(caller,'catalog',j.username);
  if operation='complete' then
    if j.status in ('queued','processing','published') then return to_jsonb(j)-'lease'-'lease_until'; end if;
    if j.status<>'uploading' then raise exception 'This upload cannot be submitted.' using errcode='22023'; end if;
    prefix=caller||'/'||j.id||'/';
    for item in select * from (values ('video',j.video_bytes,j.video_type),('image',j.image_bytes,j.image_type)) x(name,bytes,mime) loop
      if not exists(select 1 from storage.objects where bucket_id='coverlane-uploads' and name=prefix||item.name
        and (metadata->>'size')::bigint=item.bytes and metadata->>'mimetype'=item.mime) then
        raise exception 'The files have not finished uploading. Resume the upload.' using errcode='22023'; end if;
    end loop;
    update cl_cover_uploads set status='queued',updated_at=now() where id=j.id returning * into j;
  elsif operation='retry' then
    if j.status<>'failed' or j.cleaned_at is not null or j.attempts>=6 then raise exception 'Select your video again to start a new upload.' using errcode='22023'; end if;
    update cl_cover_uploads set status='queued',next_attempt_at=now(),error=null,updated_at=now() where id=j.id returning * into j;
  else raise exception 'Upload action unavailable.' using errcode='22023'; end if;
  return to_jsonb(j)-'lease'-'lease_until';
end;
$$;
revoke all on function public.cl_cover_upload_api(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.cl_cover_upload_api(uuid,text,jsonb) to service_role;

create function public.cl_cover_upload_worker(operation text,input jsonb default '{}') returns jsonb
language plpgsql set search_path=public,pg_temp as $$
declare j cl_cover_uploads; result jsonb; p jsonb; track jsonb; base text; f text;
begin
  if operation='due' then return to_jsonb(exists(select 1 from cl_cover_uploads where
    (status='queued' and next_attempt_at<=now()) or (status='processing' and lease_until<now()))); end if;
  if operation='claim' then
    update cl_cover_uploads set status='failed',error='Processing was interrupted. Please retry.',updated_at=now()
      where status='processing' and lease_until<now() and attempts>=3;
    select * into j from cl_cover_uploads where (status='queued' and next_attempt_at<=now())
      or (status='processing' and lease_until<now() and attempts<3) order by created_at for update skip locked limit 1;
    if not found then return 'null'; end if;
    update cl_cover_uploads set status='processing',lease=gen_random_uuid(),lease_until=now()+interval '20 minutes',
      attempts=attempts+1,updated_at=now() where id=j.id returning * into j; return to_jsonb(j);
  elsif operation='push-claim' then
    -- Drop queued notifications after sign-out/rebinding, revocation, or hiding.
    update cl_cover_push n set status='done' where n.status in ('pending','sending') and not exists(
      select 1 from cl_cover_uploads u join cl_cover_devices d on d.token=n.token and d.user_id=u.user_id
      join sf_creators c on c.username=u.username and not c.deleting
      where u.id=n.upload_id and u.seen_at is null and u.published_at>now()-interval '24 hours'
        and (exists(select 1 from cl_creator_admins where user_id=u.user_id)
          or exists(select 1 from cl_creator_grants where user_id=u.user_id and username=u.username)
          or exists(select 1 from cl_creator_owners where user_id=u.user_id and username=u.username))
        and exists(select 1 from jsonb_array_elements(c.data->'tracks') t where t->>'uploadId'=u.id::text and t->'publication'->>'status'='published'));
    with pending as (select n.upload_id,n.token from cl_cover_push n where n.status in ('pending','sending') and n.next_attempt_at<=now() and n.attempts<5 for update skip locked limit 50),
    claimed as (update cl_cover_push n set status='sending',attempts=n.attempts+1,next_attempt_at=now()+interval '5 minutes'
      from pending x where n.upload_id=x.upload_id and n.token=x.token returning n.*)
    select coalesce(jsonb_agg(to_jsonb(n)||jsonb_build_object('title',u.title,'username',u.username,'user_id',u.user_id)),'[]') into result
      from claimed n join cl_cover_uploads u on u.id=n.upload_id; return result;
  elsif operation='push-result' then
    update cl_cover_push set status=case when input->>'ticket' is not null then 'ticket' when input->>'permanent'='true' then 'failed' else 'pending' end,
      ticket_id=input->>'ticket',error=left(input->>'error',300),next_attempt_at=now()+interval '15 minutes'
      where upload_id=(input->>'id')::uuid and token=input->>'token' and status='sending';
    if input->>'error'='DeviceNotRegistered' then delete from cl_cover_devices where token=input->>'token'; end if;
    return 'true';
  elsif operation='receipts' then
    select coalesce(jsonb_agg(to_jsonb(n)),'[]') into result from (select * from cl_cover_push where status='ticket' and next_attempt_at<=now() limit 100) n; return result;
  elsif operation='receipt-result' then
    update cl_cover_push set status=case when input->>'ok'='true' then 'done' else 'failed' end,error=input->>'error'
      where ticket_id=input->>'ticket';
    if input->>'error'='DeviceNotRegistered' then delete from cl_cover_devices where token in (select token from cl_cover_push where ticket_id=input->>'ticket'); end if;
    return 'true';
  elsif operation='cleanup' then
    select coalesce(jsonb_agg(to_jsonb(q)),'[]') into result from (select id,user_id from cl_cover_uploads where cleaned_at is null and
      (status='published' or status='cancelled' or (status='failed' and updated_at<now()-interval '7 days') or (status='uploading' and created_at<now()-interval '24 hours')) limit 50) q; return result;
  elsif operation='cleaned' then
    update cl_cover_uploads set cleaned_at=now(),status=case when status='uploading' then 'cancelled' else status end where id=(input->>'id')::uuid; return 'true';
  end if;
  select * into j from cl_cover_uploads where id=(input->>'id')::uuid for update;
  if not found then raise exception 'Upload not found.' using errcode='22023'; end if;
  if operation='publish' and j.status='published' then return to_jsonb(j); end if;
  if j.status<>'processing' or j.lease is distinct from (input->>'lease')::uuid or j.lease_until<now() then
    raise exception 'Upload lease expired.' using errcode='42501'; end if;
  if operation='fail' then
    update cl_cover_uploads set status=case when input->>'retryable'='true' and attempts<3 then 'queued' else 'failed' end,
      next_attempt_at=now()+interval '2 minutes',error=left(coalesce(input->>'error','Could not process this video. Please retry.'),300),updated_at=now(),lease=null,lease_until=null where id=j.id;
    return 'true';
  elsif operation='publish' then
    perform cl_web_creator_access(j.user_id,'catalog',j.username);
    base=j.username||'-upload-'||replace(j.id::text,'-','');
    track=input->'track';
    if jsonb_typeof(track->'duration') is distinct from 'number' or not ((track->>'duration')::numeric>0 and (track->>'duration')::numeric<=600)
      or track->>'audio' is distinct from base||'.m4a' or track->>'video' is distinct from base||'.mp4'
      or track->>'artwork' is distinct from base||'.jpg' then raise exception 'Invalid processed cover.' using errcode='22023'; end if;
    foreach f in array array[base||'.m4a',base||'.mp4',base||'.jpg'] loop
      if not exists(select 1 from storage.objects where bucket_id='songify-media' and name=f and (metadata->>'size')::bigint>0) then
        raise exception 'Processed media is incomplete.' using errcode='22023'; end if;
    end loop;
    track=jsonb_build_object('id','upload-'||replace(j.id::text,'-',''),'source','upload','uploadId',j.id,'creatorUsername',j.username,
      'title',j.title,'originalArtist',j.original_artist,'caption','Cover of '||j.title||' by '||j.original_artist,
      'sourceUrl','','publishedAt',now(),'likeCount',null,'duration',track->'duration','audio',track->'audio',
      'video',track->'video','artwork',track->'artwork','bytes',track->'bytes','color',track->'color',
      'publication',jsonb_build_object('kind','likely_song','status','published','reason','Uploaded by the creator'));
    select data into p from sf_creators where username=j.username and not deleting for update;
    if p is null then raise exception 'Creator no longer available.' using errcode='42501'; end if;
    -- Atomic publication, job completion and notification enqueue. Imports merge
    -- with existing tracks, so later Instagram checks preserve uploaded songs.
    update sf_creators set data=p||jsonb_build_object('tracks',jsonb_build_array(track)||coalesce(p->'tracks','[]'),'updatedAt',now()) where username=j.username;
    update cl_cover_uploads set status='published',published_at=now(),updated_at=now(),error=null,lease=null,lease_until=null where id=j.id returning * into j;
    insert into cl_cover_push(upload_id,token) select j.id,token from cl_cover_devices where user_id=j.user_id and updated_at>now()-interval '90 days' on conflict do nothing;
    return to_jsonb(j);
  end if;
  raise exception 'Worker action unavailable.' using errcode='22023';
end;
$$;
revoke all on function public.cl_cover_upload_worker(text,jsonb) from public,anon,authenticated;
grant execute on function public.cl_cover_upload_worker(text,jsonb) to service_role;

create table public.cl_cover_dispatch_state(id boolean primary key default true check(id),last_started_at timestamptz not null default '-infinity');
insert into public.cl_cover_dispatch_state default values;
alter table public.cl_cover_dispatch_state enable row level security;
revoke all on public.cl_cover_dispatch_state from public,anon,authenticated;
grant all on public.cl_cover_dispatch_state to service_role;
create function public.cl_cover_dispatch() returns boolean language plpgsql set search_path=public,pg_temp as $$
begin
  perform 1 from cl_cover_dispatch_state where id and last_started_at<now()-interval '45 seconds' for update skip locked;
  if not found or not (cl_cover_upload_worker('due')::text)::boolean then return false; end if;
  if (select count(*) from cl_cover_uploads where status='processing' and lease_until>now())>=2 then return false; end if;
  update cl_cover_dispatch_state set last_started_at=now() where id; return true;
end $$;
revoke all on function public.cl_cover_dispatch() from public,anon,authenticated;
grant execute on function public.cl_cover_dispatch() to service_role;
