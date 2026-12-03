-- Public-profile metadata has its own lightweight daily queue. Reel ingestion,
-- creator edits, and the public/mobile API remain independent of this job.
create table public.cl_follower_refresh (
  id boolean primary key default true check(id),
  enabled boolean not null default false,
  interval_hours integer not null default 24 check(interval_hours between 24 and 168),
  free_credit_ceiling numeric not null default 4.50 check(free_credit_ceiling between 0 and 5),
  max_batch integer not null default 100 check(max_batch between 1 and 100),
  next_attempt_at timestamptz not null default now(),
  lease uuid, lease_until timestamptz, job jsonb,
  last_attempt_at timestamptz, last_finished_at timestamptz,
  status text not null default 'ready', last_error text, last_result jsonb
);
insert into public.cl_follower_refresh(id) values(true);
create table public.cl_follower_sources (
  username text primary key references public.sf_creators(username) on delete cascade,
  next_check_at timestamptz not null default now(),
  last_attempt_at timestamptz, last_success_at timestamptz,
  failures integer not null default 0, last_error text
);
alter table public.cl_follower_refresh enable row level security;
alter table public.cl_follower_sources enable row level security;
revoke all on public.cl_follower_refresh,public.cl_follower_sources from public,anon,authenticated;
grant all on public.cl_follower_refresh,public.cl_follower_sources to service_role;

create function public.cl_follower_eligible(target text) returns boolean
language sql stable set search_path=public,pg_temp as $$
  select exists(select 1 from sf_creators c where c.username=target and not c.deleting
    and coalesce(c.data->>'source','instagram')='instagram'
    and coalesce(c.data->>'reviewOnly','false')<>'true'
    and coalesce(c.data->'sync'->>'enabled','true')<>'false'
    and not exists(select 1 from sf_deleted_creators d
      where d.username_hash=encode(sha256(convert_to(c.username,'UTF8')),'hex')))
$$;
revoke all on function public.cl_follower_eligible(text) from public,anon,authenticated;
grant execute on function public.cl_follower_eligible(text) to service_role;

create function public.cl_follower_api(action text,payload jsonb default '{}') returns jsonb
language plpgsql set search_path=public,pg_temp as $$
declare cfg cl_follower_refresh; names text[]; target text; item jsonb; profile jsonb;
  amount numeric; spent numeric; budget numeric; usage numeric; reservation uuid;
  count_value bigint; updated integer=0; skipped integer=0; failed integer=0;
  result jsonb; error_text text; display text; run_cost numeric; source cl_follower_sources;
begin
  if action='health' then
    select * into cfg from cl_follower_refresh where id;
    return (to_jsonb(cfg)-'lease') || jsonb_build_object(
      'eligibleCreators',(select count(*) from sf_creators where cl_follower_eligible(username)),
      'sources',(select coalesce(jsonb_agg(to_jsonb(s)||jsonb_build_object('followers',c.data->'followers',
        'followersCount',c.data->'followersCount') order by s.username),'[]')
        from cl_follower_sources s join sf_creators c using(username) where cl_follower_eligible(s.username)));
  end if;
  select * into cfg from cl_follower_refresh where id for update;
  if action='peek' then
    return jsonb_build_object('enabled',cfg.enabled,'due',cfg.next_attempt_at<=now(),
      'pending',cfg.job is not null,'busy',coalesce(cfg.lease_until>now(),false),
      'status',cfg.status,'phase',cfg.job->>'phase');
  elsif action='unavailable' then
    if cfg.job is null and (cfg.lease_until is null or cfg.lease_until<=now()) then
      update cl_follower_refresh set status='provider_unavailable',last_error='Provider usage could not be verified; no scrape started.',
        last_attempt_at=now(),next_attempt_at=now()+interval '1 hour' where id;
    end if;
    return jsonb_build_object('status','provider_unavailable');
  elsif action='claim' then
    if not cfg.enabled then return jsonb_build_object('status','disabled'); end if;
    if cfg.lease_until>now() then return jsonb_build_object('status','busy'); end if;
    if cfg.next_attempt_at>now() then return jsonb_build_object('status',cfg.status); end if;
    if cfg.job is not null then
      -- A lost start response is not permission to purchase another scrape.
      if cfg.job->>'phase' in ('starting','ambiguous') and cfg.job->>'runId' is null then
        update cl_follower_refresh set status='needs_review',last_error='Provider start needs reconciliation; no duplicate run was started.',
          job=job||'{"phase":"ambiguous"}'::jsonb,next_attempt_at=now()+interval '1 day' where id;
        return jsonb_build_object('status','needs_review');
      end if;
    else
      insert into cl_follower_sources(username)
        select username from sf_creators where cl_follower_eligible(username) on conflict do nothing;
      select array_agg(username order by username) into names from (
        select username from cl_follower_sources where next_check_at<=now() and cl_follower_eligible(username)
        order by next_check_at,username limit cfg.max_batch
      ) due;
      if coalesce(cardinality(names),0)=0 then
        update cl_follower_refresh set status='up_to_date',next_attempt_at=least(now()+interval '1 hour',
          coalesce((select min(next_check_at) from cl_follower_sources where cl_follower_eligible(username)),now()+interval '1 hour')) where id;
        return jsonb_build_object('status','up_to_date');
      end if;
      -- A hard provider-side cap plus a shared DB reservation prevents runaway
      -- spending, including concurrent Reel imports and interrupted workers.
      amount=ceil((cardinality(names)*0.0026+0.01)*100)/100;
      usage=(payload->>'accountUsageUsd')::numeric;
      if usage is null or usage<0 or usage::text in ('NaN','Infinity','-Infinity') or usage+amount>cfg.free_credit_ceiling then
        update cl_follower_refresh set status='budget_paused',last_error='Provider free-credit safeguard reached.',
          last_attempt_at=now(),next_attempt_at=now()+interval '6 hours' where id;
        return jsonb_build_object('status','budget_paused','requiredReservation',amount);
      end if;
      select monthly_provider_usd into budget from cl_sync_config where id for update;
      select coalesce(sum(s.amount),0) into spent from cl_sync_spend s where created_at>=date_trunc('month',now());
      if budget is null or spent+amount>budget then
        update cl_follower_refresh set status='budget_paused',last_error='Shared monthly provider budget reached.',
          last_attempt_at=now(),next_attempt_at=now()+interval '6 hours' where id;
        return jsonb_build_object('status','budget_paused');
      end if;
      insert into cl_sync_spend(username,amount) values('__followers__',amount) returning id into reservation;
      cfg.job=jsonb_build_object('reservation',reservation,'usernames',names,'maxCharge',amount,'phase','reserved','startedAt',now());
      update cl_follower_sources set last_attempt_at=now() where username=any(names);
    end if;
    cfg.lease=gen_random_uuid();
    update cl_follower_refresh set job=cfg.job,lease=cfg.lease,lease_until=now()+interval '3 minutes',
      status='running',last_attempt_at=now(),last_error=null where id;
    return jsonb_build_object('status','claimed','lease',cfg.lease,'job',cfg.job);
  end if;
  if cfg.job is null or cfg.lease is distinct from (payload->>'lease')::uuid or cfg.lease_until<=now() then
    raise exception 'Follower refresh lease expired';
  end if;
  if action='starting' then
    if cfg.job->>'phase'<>'reserved' then raise exception 'Follower job was already started'; end if;
    update cl_follower_refresh set job=job||'{"phase":"starting"}'::jsonb where id;
  elsif action='started' then
    if coalesce(payload->>'runId','') !~ '^[A-Za-z0-9]{10,30}$'
      or cfg.job->>'phase' not in ('starting','running')
      or (cfg.job->>'runId' is not null and cfg.job->>'runId'<>payload->>'runId') then raise exception 'Invalid follower provider run'; end if;
    update cl_follower_refresh set job=job||jsonb_build_object('phase','running','runId',payload->>'runId') where id;
    update cl_sync_spend set provider_run=payload->>'runId' where id=(cfg.job->>'reservation')::uuid;
  elsif action='defer' then
    -- Keep the job and its reservation. A subsequent cron tick resumes its ID.
    update cl_follower_refresh set lease=null,lease_until=null,next_attempt_at=now()+interval '5 minutes',
      status=case when payload->>'error' is null then 'waiting' else 'retrying' end,
      last_error=left(payload->>'error',200) where id;
  elsif action='finish' then
    if cfg.job->>'phase'<>'running' or cfg.job->>'runId' is distinct from payload->>'runId' then raise exception 'Follower provider run mismatch'; end if;
    if jsonb_typeof(payload->'results') is distinct from 'array' or jsonb_array_length(payload->'results')>100 then raise exception 'Invalid follower results'; end if;
    select array_agg(value) into names from jsonb_array_elements_text(cfg.job->'usernames');
    if exists(select 1 from jsonb_array_elements(payload->'results') r where not (r->>'username'=any(names)) or r->>'username' is null)
      or exists(select 1 from jsonb_array_elements(payload->'results') r group by r->>'username' having count(*)>1) then raise exception 'Unrequested or duplicate follower result'; end if;
    foreach target in array names loop
      -- Lock the live creator first. A concurrent delete/import/edit cannot be
      -- undone by writing a stale, whole-profile snapshot.
      select data into profile from sf_creators where username=target for update;
      if not found or not cl_follower_eligible(target) then skipped=skipped+1; continue; end if;
      select * into source from cl_follower_sources where username=target for update;
      select value into item from jsonb_array_elements(payload->'results') where value->>'username'=target;
      error_text=coalesce(item->>'error','Missing or invalid follower count');
      if item->>'error' is null and jsonb_typeof(item->'followersCount')='number'
          and (item->>'followersCount') ~ '^[0-9]{1,11}$' and (item->>'followersCount')::numeric<=10000000000 then
        count_value=(item->>'followersCount')::bigint;
        display=case when count_value>=1000000000 then trim(trailing '.' from trim(trailing '0' from round(count_value/1000000000.0,1)::text))||'B'
          when count_value>=999950 then trim(trailing '.' from trim(trailing '0' from round(count_value/1000000.0,1)::text))||'M'
          when count_value>=1000 then trim(trailing '.' from trim(trailing '0' from round(count_value/1000.0,1)::text))||'K'
          else count_value::text end;
        if coalesce((profile->>'followersUpdatedAt')::timestamptz,'epoch') <= (cfg.job->>'startedAt')::timestamptz then
          update sf_creators set data=data||jsonb_build_object('followers',display,'followersCount',count_value,
            'followersUpdatedAt',now(),'updatedAt',now()) where username=target;
          updated=updated+1;
        else skipped=skipped+1; end if;
        update cl_follower_sources set last_success_at=now(),failures=0,last_error=null,
          next_check_at=now()+make_interval(hours=>cfg.interval_hours) where username=target;
      else
        failed=failed+1;
        update cl_follower_sources set failures=failures+1,last_error=left(error_text,200),
          next_check_at=now()+make_interval(hours=>least(168,2*power(2,least(failures,7)))::int) where username=target;
      end if;
    end loop;
    -- Unknown/late billing retains the full reservation, never assumes free.
    run_cost=(payload->>'cost')::numeric;
    if run_cost is not null and run_cost>=0 and run_cost::text not in ('NaN','Infinity','-Infinity') then
      update cl_sync_spend set amount=run_cost,settled=true where id=(cfg.job->>'reservation')::uuid;
    end if;
    result=jsonb_build_object('updated',updated,'failed',failed,'skipped',skipped,'runId',payload->>'runId','cost',run_cost,'finishedAt',now());
    update cl_follower_refresh set job=null,lease=null,lease_until=null,last_finished_at=now(),last_result=result,
      status=case when failed>0 then 'partial' else 'up_to_date' end,
      last_error=case when failed>0 then 'Some profiles could not be checked; previous counts were retained.' end,
      next_attempt_at=least(now()+interval '1 hour',coalesce((select min(next_check_at) from cl_follower_sources where cl_follower_eligible(username)),now()+interval '1 hour')) where id;
    insert into cl_sync_events(kind,detail) values('followers-refreshed',result);
    return result;
  else raise exception 'Invalid follower action'; end if;
  return 'true';
end $$;
revoke all on function public.cl_follower_api(text,jsonb) from public,anon,authenticated;
grant execute on function public.cl_follower_api(text,jsonb) to service_role;
