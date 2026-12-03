-- Service-only durable ingestion. Public clients keep using the existing catalog.
create table public.cl_sync_config (
  id boolean primary key default true check(id),
  enabled boolean not null default false,
  discovery_minutes integer not null default 360 check(discovery_minutes between 60 and 10080),
  monthly_provider_usd numeric not null default 4 check(monthly_provider_usd between 0 and 1000),
  max_run_usd numeric not null default 0.35 check(max_run_usd between 0.01 and 5)
);
insert into public.cl_sync_config(id) values(true);

create table public.cl_sync_sources (
  username text primary key references public.sf_creators(username) on delete cascade,
  enabled boolean not null default true,
  next_scan_at timestamptz not null default now(),
  scan_since timestamptz not null default now() - interval '2 days',
  scan_limit integer not null default 100 check(scan_limit between 1 and 5000),
  lease uuid,
  lease_until timestamptz,
  job jsonb,
  last_attempt_at timestamptz,
  last_success_at timestamptz,
  retry_after timestamptz not null default now(),
  failures integer not null default 0,
  last_error text
);
create table public.cl_sync_candidates (
  username text not null references public.cl_sync_sources(username) on delete cascade,
  code text not null check(code ~ '^[A-Za-z0-9_-]{5,20}$'),
  metadata jsonb not null,
  likes bigint check(likes >= 0),
  status text not null check(status in ('pending','eligible','published','hidden')),
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  next_check_at timestamptz not null default now(),
  failures integer not null default 0,
  last_error text,
  primary key(username,code)
);
create index cl_sync_candidates_due on public.cl_sync_candidates(username,next_check_at);
create table public.cl_sync_spend (
  id uuid primary key default gen_random_uuid(),
  username text not null,
  created_at timestamptz not null default now(),
  amount numeric not null check(amount >= 0),
  provider_run text,
  settled boolean not null default false
);
create index cl_sync_spend_month on public.cl_sync_spend(created_at);
create table public.cl_sync_events (
  id bigint generated always as identity primary key,
  username text,
  created_at timestamptz not null default now(),
  kind text not null,
  detail jsonb not null default '{}'
);
alter table public.cl_sync_config enable row level security;
alter table public.cl_sync_sources enable row level security;
alter table public.cl_sync_candidates enable row level security;
alter table public.cl_sync_spend enable row level security;
alter table public.cl_sync_events enable row level security;
revoke all on public.cl_sync_config, public.cl_sync_sources, public.cl_sync_candidates, public.cl_sync_spend, public.cl_sync_events from public, anon, authenticated;
grant all on public.cl_sync_config, public.cl_sync_sources, public.cl_sync_candidates, public.cl_sync_spend, public.cl_sync_events to service_role;
grant usage,select on sequence public.cl_sync_events_id_seq to service_role;

create or replace function public.cl_sync_api(action text, payload jsonb default '{}') returns jsonb
language plpgsql set search_path = public, pg_temp as $$
declare cfg cl_sync_config; src cl_sync_sources; candidate cl_sync_candidates; profile jsonb; existing jsonb;
  result jsonb; item jsonb; track jsonb; decision jsonb; reel_code text; state text; reel_likes bigint; seen timestamptz;
  reservation uuid; lease_id uuid; due boolean; total numeric; count_new integer; expected text; target text;
begin
  select * into cfg from cl_sync_config where id;
  if action='health' then
    return jsonb_build_object('enabled',cfg.enabled,'discoveryMinutes',cfg.discovery_minutes,
      'monthlyProviderLimit',cfg.monthly_provider_usd,
      'reservedOrSpent',(select coalesce(sum(amount),0) from cl_sync_spend where created_at>=date_trunc('month',now())),
      'sources',(select coalesce(jsonb_agg(to_jsonb(s)-'lease'-'job'),'[]') from cl_sync_sources s),
      'candidates',(select coalesce(jsonb_object_agg(status,n),'{}') from (select status,count(*) n from cl_sync_candidates group by status) counts),
      'recentEvents',(select coalesce(jsonb_agg(e),'[]') from (select * from cl_sync_events order by id desc limit 50) e));
  elsif action='claim' then
    if not cfg.enabled then return null; end if;
    -- New operator-imported public profiles join automatically; removed profiles cascade out.
    insert into cl_sync_sources(username)
      select c.username from sf_creators c where not c.deleting
        and coalesce(c.data->>'source','instagram')='instagram'
        and coalesce(c.data->>'reviewOnly','false')<>'true'
        and coalesce(c.data->'sync'->>'enabled','true')<>'false'
        and not exists(select 1 from sf_deleted_creators d where d.username_hash=encode(sha256(convert_to(c.username,'UTF8')),'hex'))
      on conflict do nothing;
    select s.* into src from cl_sync_sources s join sf_creators c using(username)
      where s.enabled and not c.deleting and coalesce(c.data->'sync'->>'enabled','true')<>'false'
        and (payload->>'username' is null or s.username=payload->>'username')
        and (s.lease_until is null or s.lease_until<now()) and s.retry_after<=now()
        and (s.next_scan_at<=now() or s.job is not null or exists(select 1 from cl_sync_candidates t where t.username=s.username and t.status<>'hidden' and t.next_check_at<=now()))
      order by s.last_attempt_at nulls first,s.username for update of s skip locked limit 1;
    if not found then return null; end if;
    lease_id=gen_random_uuid();
    update cl_sync_sources set lease=lease_id,lease_until=now()+interval '25 minutes',last_attempt_at=now() where username=src.username;
    select coalesce(jsonb_agg(code),'[]') into result from (select t.code from cl_sync_candidates t where t.username=src.username and t.status<>'hidden' and t.next_check_at<=now() order by t.next_check_at,t.code limit 25) pending;
    delete from cl_sync_events where created_at<now()-interval '30 days';
    return jsonb_build_object('username',src.username,'lease',lease_id,'since',src.scan_since,'limit',src.scan_limit,
      'discover',src.next_scan_at<=now(),'codes',result,'job',src.job,'maxCharge',cfg.max_run_usd);
  end if;

  target=payload->>'username';
  -- Lock the creator before the source, matching deletion and publication lock order.
  select data into profile from sf_creators where username=target and not deleting for update;
  if not found then raise exception 'Creator is removed or unavailable'; end if;
  select * into src from cl_sync_sources where username=target for update;
  if not found or not src.enabled or not cfg.enabled or src.lease is distinct from (payload->>'lease')::uuid or src.lease_until<=now() then
    raise exception 'Sync lease expired or disabled';
  end if;
  if coalesce(profile->'sync'->>'enabled','true')='false' then raise exception 'Creator sync is disabled'; end if;
  if action='heartbeat' then
    update cl_sync_sources set lease_until=now()+interval '25 minutes' where username=target; return 'true';
  elsif action='reserve' then
    if src.job is not null then return src.job; end if;
    -- Serialize budget reservations, including runs that are interrupted before settlement.
    perform 1 from cl_sync_config where id for update;
    select coalesce(sum(amount),0) into total from cl_sync_spend where created_at>=date_trunc('month',now());
    if total+cfg.max_run_usd>cfg.monthly_provider_usd then raise exception 'Monthly public-provider budget reached'; end if;
    if payload->>'kind' not in ('discover','recheck') then raise exception 'Invalid sync job'; end if;
    insert into cl_sync_spend(username,amount) values(target,cfg.max_run_usd) returning id into reservation;
    result=jsonb_build_object('kind',payload->>'kind','since',src.scan_since,'limit',src.scan_limit,'codes',coalesce(payload->'codes','[]'),
      'startedAt',now(),'reservation',reservation,'maxCharge',cfg.max_run_usd);
    update cl_sync_sources set job=result where username=target; return result;
  elsif action='provider-started' then
    if src.job is null or (src.job->>'runId' is not null and src.job->>'runId'<>payload->>'runId') then raise exception 'Provider run does not match active job'; end if;
    if coalesce(payload->>'runId','') !~ '^[A-Za-z0-9]{10,30}$' then raise exception 'Invalid provider run'; end if;
    update cl_sync_sources set job=job||jsonb_build_object('runId',payload->>'runId') where username=target;
    update cl_sync_spend set provider_run=payload->>'runId' where id=(src.job->>'reservation')::uuid; return 'true';
  elsif action='observe' then
    if jsonb_typeof(payload->'reels')<>'array' or jsonb_array_length(payload->'reels')>50 then raise exception 'Invalid observation batch'; end if;
    for item in select value from jsonb_array_elements(payload->'reels') loop
      reel_code=item->>'code';
      if coalesce(reel_code,'') !~ '^[A-Za-z0-9_-]{5,20}$' or item->'artist'->>'username' is distinct from target then raise exception 'Reel owner does not match'; end if;
      reel_likes=null;
      if jsonb_typeof(item->'likeCount')='number' and (item->>'likeCount') ~ '^[0-9]+$' then reel_likes=(item->>'likeCount')::bigint; end if;
      seen=(item->>'publishedAt')::timestamptz;
      if seen is null or seen>now()+interval '1 day' then raise exception 'Invalid Reel date'; end if;
      select value into existing from jsonb_array_elements(coalesce(profile->'tracks','[]')) where value->>'id'=reel_code limit 1;
      state=case when existing->'publication'->>'status' in ('hidden','deleted','pending') then 'hidden'
        when existing->>'audio' is not null then 'published' when reel_likes>=1000 and item->>'videoUrl' is not null then 'eligible' else 'pending' end;
      insert into cl_sync_candidates(username,code,metadata,likes,status,next_check_at)
        values(target,reel_code,item,reel_likes,state,case when state='eligible' then now() when state='published' or seen<now()-interval '30 days' then now()+interval '7 days' when seen<now()-interval '7 days' then now()+interval '1 day' else now()+interval '6 hours' end)
        on conflict(username,code) do update set metadata=excluded.metadata,likes=excluded.likes,status=excluded.status,last_seen_at=now(),next_check_at=excluded.next_check_at,failures=0,last_error=null;
      if existing is not null and reel_likes is not null and state='published' then
        select jsonb_agg(case when value->>'id'=reel_code then value||jsonb_build_object('likeCount',reel_likes,'likesCheckedAt',now()) else value end) into result from jsonb_array_elements(profile->'tracks');
        profile=profile||jsonb_build_object('tracks',result,'updatedAt',now());
      end if;
    end loop;
    select coalesce(jsonb_agg(value order by (value->>'likeCount')::bigint desc nulls last,value->>'publishedAt' desc,value->>'id'),'[]') into result from jsonb_array_elements(coalesce(profile->'tracks','[]'));
    update sf_creators set data=profile||jsonb_build_object('tracks',result) where username=target;
    return 'true';
  elsif action='job-complete' then
    if src.job is null then raise exception 'No active provider job'; end if;
    total=(payload->>'cost')::numeric;
    if total is null or total<0 or total>(src.job->>'maxCharge')::numeric+0.01 then raise exception 'Unexpected provider charge'; end if;
    update cl_sync_spend set amount=total,settled=true where id=(src.job->>'reservation')::uuid;
    due=coalesce((payload->>'complete')::boolean,false);
    if src.job->>'kind'='discover' then
      update cl_sync_sources set scan_since=case when due then greatest(scan_since,(src.job->>'startedAt')::timestamptz-interval '2 hours') else scan_since end,
        scan_limit=case when due then 100 else least(scan_limit*2,5000) end,
        next_scan_at=now()+case when due then make_interval(mins=>cfg.discovery_minutes) else interval '6 hours' end,
        last_success_at=case when due then now() else last_success_at end,
        last_error=case when due then null else 'Discovery incomplete; watermark retained and scan will be retried' end,
        failures=case when due then 0 else failures+1 end,job=null where username=target;
    else
      -- Missing/removed direct URLs back off; they do not busy-loop or erase songs.
      update cl_sync_candidates set next_check_at=greatest(next_check_at,now()+interval '6 hours')
        where username=target and code in (select jsonb_array_elements_text(src.job->'codes'));
      update cl_sync_sources set job=null where username=target;
    end if;
    insert into cl_sync_events(username,kind,detail) values(target,case when due then 'checked' else 'partial' end,jsonb_build_object('runId',src.job->>'runId','cost',total,'kind',src.job->>'kind'));
    return 'true';
  elsif action='ready' then
    select coalesce(jsonb_agg(metadata),'[]') into result from (select metadata from cl_sync_candidates where username=target and status='eligible' and next_check_at<=now() order by likes desc limit 10) ready;
    return result;
  elsif action in ('asset-plan','publish','candidate-failed') then
    reel_code=payload->>'code';
    select * into candidate from cl_sync_candidates where username=target and code=reel_code for update;
    if not found or candidate.status<>'eligible' or candidate.likes<1000 or candidate.likes is null then raise exception 'Reel is not eligible'; end if;
    select value into existing from jsonb_array_elements(coalesce(profile->'tracks','[]')) where value->>'id'=reel_code limit 1;
    if existing->'publication'->>'status' in ('hidden','deleted','pending') then raise exception 'Song was hidden or removed'; end if;
    if action='candidate-failed' then
      update cl_sync_candidates set failures=failures+1,last_error=left(payload->>'message',250),next_check_at=now()+make_interval(hours=>least(24,2^(least(failures,4)+1))::integer) where username=target and code=reel_code;
      insert into cl_sync_events(username,kind,detail) values(target,'media-failed',jsonb_build_object('code',reel_code,'message',left(payload->>'message',250)));return 'true';
    end if;
    result=jsonb_build_object('audio',target||'-'||reel_code||'.m4a','video',target||'-'||reel_code||'.mp4','artwork',target||'-'||reel_code||'-poster-v1.jpg');
    if action='asset-plan' then return result; end if;
    track=payload->'track';
    if track->>'id' is distinct from reel_code or not coalesce((track->>'duration')::numeric>0 and (track->>'duration')::numeric<=14400,false) then raise exception 'Invalid processed track'; end if;
    for expected in select value from jsonb_each_text(result) loop
      if not exists(select 1 from storage.objects where bucket_id='songify-media' and name=expected and (metadata->>'size')::bigint>0 and (metadata->>'size')::bigint<=52428800) then raise exception 'Processed media is not uploaded'; end if;
    end loop;
    decision=case when existing->'publication' ? 'reviewedAt' then existing->'publication'
      else jsonb_build_object('kind','reel','status','published','policyVersion','likes-v2','mode','auto_songs','classifiedAt',now()) end;
    track=(candidate.metadata-'code'-'videoUrl'-'artist')||track||result||jsonb_build_object('id',reel_code,'likeCount',candidate.likes,'likesCheckedAt',candidate.last_seen_at,'publication',decision,'catalogSyncedAt',now());
    select coalesce(jsonb_agg(value),'[]') into result from jsonb_array_elements(coalesce(profile->'tracks','[]')) where value->>'id'<>reel_code;
    result=result||jsonb_build_array(track);
    select jsonb_agg(value order by (value->>'likeCount')::bigint desc nulls last,value->>'publishedAt' desc,value->>'id') into result from jsonb_array_elements(result);
    update sf_creators set data=profile||jsonb_build_object('tracks',result,'updatedAt',now()) where username=target;
    update cl_sync_candidates set status='published',next_check_at=now()+interval '7 days',failures=0,last_error=null where username=target and code=reel_code;
    insert into cl_sync_events(username,kind,detail) values(target,'published',jsonb_build_object('code',reel_code,'likes',candidate.likes));return 'true';
  elsif action='finish' then
    update cl_sync_sources set lease=null,lease_until=null where username=target;return 'true';
  elsif action='failed' then
    -- A provider run can be resumed after a worker interruption. Terminal errors clear it explicitly.
    if coalesce((payload->>'terminal')::boolean,false) then
      update cl_sync_sources set job=null where username=target;
    end if;
    update cl_sync_sources set lease=null,lease_until=null,failures=failures+1,last_error=left(payload->>'message',250),
      retry_after=now()+make_interval(hours=>least(24,2^(least(failures,4)+1))::integer),
      next_scan_at=greatest(next_scan_at,now()+make_interval(hours=>least(24,2^(least(failures,4)+1))::integer)) where username=target;
    update cl_sync_candidates set next_check_at=greatest(next_check_at,now()+interval '2 hours') where username=target and next_check_at<=now();
    insert into cl_sync_events(username,kind,detail) values(target,'failed',jsonb_build_object('message',left(payload->>'message',250)));return 'true';
  end if;
  raise exception 'Unknown sync action';
end;
$$;
revoke all on function public.cl_sync_api(text,jsonb) from public,anon,authenticated;
grant execute on function public.cl_sync_api(text,jsonb) to service_role;

-- Snapshot imports must be additive: only explicit creator/admin tombstones remove songs.
create or replace function public.cl_merge_import_tracks(previous jsonb, incoming jsonb) returns jsonb
language sql immutable set search_path=public,pg_temp as $$
  with merged as (
    select coalesce(n.value,o.value) ||
      case when o.value->'publication' ? 'reviewedAt' or o.value->'publication'->>'status' in ('hidden','deleted')
        then jsonb_build_object('publication',o.value->'publication') else '{}'::jsonb end ||
      case when coalesce(o.value->>'likesCheckedAt','')>coalesce(n.value->>'likesCheckedAt','')
        then jsonb_build_object('likeCount',o.value->'likeCount','likesCheckedAt',o.value->'likesCheckedAt') else '{}'::jsonb end as value
    from jsonb_array_elements(coalesce(previous,'[]')) o
    full join jsonb_array_elements(coalesce(incoming,'[]')) n on n.value->>'id'=o.value->>'id'
  ) select coalesce(jsonb_agg(value order by (value->>'likeCount')::bigint desc nulls last,value->>'publishedAt' desc,value->>'id'),'[]') from merged;
$$;
revoke all on function public.cl_merge_import_tracks(jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.cl_merge_import_tracks(jsonb,jsonb) to service_role;

-- Preserve the current API's other operations and replace only its snapshot merge.
do $$
declare definition text; start_at integer; end_at integer;
begin
  definition=pg_get_functiondef('public.sf_api(text,text,jsonb)'::regprocedure);
  start_at=strpos(definition,'    -- Retain owner profile edits and explicit publication decisions across syncs.');
  end_at=strpos(definition,'    update sf_creators set data=p || jsonb_build_object(''tracks'',result) where username=actor;');
  if start_at=0 or end_at<=start_at then raise exception 'Catalog import definition changed; review merge migration'; end if;
  definition=substr(definition,1,start_at-1)||
    '    p=old || payload || jsonb_build_object(''overrides'',coalesce(old->''overrides'',''{}''),''creatorPlaylists'',coalesce(old->''creatorPlaylists'',''[]''));
    result=cl_merge_import_tracks(old->''tracks'',payload->''tracks'');
'||substr(definition,end_at);
  execute definition;
end;
$$;
