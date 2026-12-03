-- Listener learning is private. Music analysis is service-only and never grants
-- access to an unpublished song. Existing mobile/web clients remain compatible.
create table public.cl_taste (
 user_id uuid primary key references auth.users(id) on delete cascade default auth.uid(),
 languages text[] not null default '{}' check(cardinality(languages)<=20 and languages <@ array['hi','ta','te','pa','bn','ml','kn','ko','en','ja','zh','vi','es','pt','fr','id']),
 scenes text[] not null default '{}' check(cardinality(scenes)<=10 and scenes <@ array['bollywood','indian-indie','k-pop','k-indie','j-pop']),
 hidden text[] not null default '{}' check(cardinality(hidden)<=500),
 learning boolean not null default true,
 reset_at timestamptz not null default '1970-01-01',
 updated_at timestamptz not null default now()
);
create table public.cl_listening_events (
 user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
 id text not null check(length(id) between 16 and 80),
 username text not null references public.sf_creators(username) on delete cascade,
 track_id text not null check(length(track_id) between 1 and 100),
 played_at timestamptz not null,
 heard_ms integer not null check(heard_ms>=0), duration_ms integer not null check(duration_ms between 1000 and 7200000),
 coverage real not null check(coverage between 0 and 1),
 reason text not null check(reason in ('progress','complete','skip','stop')),
 manual boolean not null, context text not null check(length(context)<=160),
 primary key(user_id,id), check(heard_ms<=duration_ms*2)
);
create index cl_listening_recent on public.cl_listening_events(user_id,played_at desc);
alter table public.cl_taste enable row level security;
alter table public.cl_listening_events enable row level security;
create policy own_taste on public.cl_taste for all to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
create policy own_listening on public.cl_listening_events for select to authenticated using(user_id=auth.uid());
revoke all on public.cl_taste, public.cl_listening_events from anon,authenticated;
grant select on public.cl_taste, public.cl_listening_events to authenticated;
grant all on public.cl_taste, public.cl_listening_events to service_role;

create function public.cl_taste_update(details jsonb) returns public.cl_taste
language plpgsql security definer set search_path=public,pg_temp as $$
declare u uuid=auth.uid(); result cl_taste;
begin
 if u is null then raise exception 'Sign in first'; end if;
 insert into cl_taste(user_id) values(u) on conflict do nothing;
 select * into result from cl_taste where user_id=u for update;
 if details ? 'languages' then result.languages=array(select jsonb_array_elements_text(details->'languages')); end if;
 if details ? 'scenes' then result.scenes=array(select jsonb_array_elements_text(details->'scenes')); end if;
 if details ? 'hidden' then result.hidden=array(select jsonb_array_elements_text(details->'hidden')); end if;
 if details ? 'learning' then result.learning=(details->>'learning')::boolean; end if;
 if details->>'reset'='true' then
   result.reset_at=now(); result.hidden='{}'; delete from cl_listening_events where user_id=u;
 end if;
 update cl_taste set languages=result.languages,scenes=result.scenes,hidden=result.hidden,learning=result.learning,reset_at=result.reset_at,updated_at=now() where user_id=u returning * into result;
 return result;
end $$;

create function public.cl_record_listens(events jsonb) returns void
language plpgsql security definer set search_path=public,pg_temp as $$
declare u uuid=auth.uid(); e jsonb; stamp timestamptz; preference cl_taste;
begin
 if u is null then raise exception 'Sign in first'; end if;
 if jsonb_typeof(events)<>'array' or jsonb_array_length(events)>25 then raise exception 'Invalid event batch'; end if;
 insert into cl_taste(user_id) values(u) on conflict do nothing;
 select * into preference from cl_taste where user_id=u for update;
 if not preference.learning then return; end if;
 for e in select value from jsonb_array_elements(events) loop
   stamp=to_timestamp((e->>'at')::numeric/1000);
   if stamp<greatest(now()-interval '90 days',preference.reset_at) or stamp>now()+interval '1 minute' then continue; end if;
   if not exists(select 1 from sf_creators c cross join lateral jsonb_array_elements(c.data->'tracks') t where not c.deleting and not coalesce((c.data->>'reviewOnly')::boolean,false) and c.username=e->>'username' and t->>'id'=e->>'trackId' and (t->>'likeCount')::numeric>=1000 and t->'publication'->>'status'='published') then continue; end if;
   insert into cl_listening_events(user_id,id,username,track_id,played_at,heard_ms,duration_ms,coverage,reason,manual,context)
   values(u,e->>'id',e->>'username',e->>'trackId',stamp,(e->>'heardMs')::integer,(e->>'durationMs')::integer,(e->>'coverage')::real,e->>'reason',(e->>'manual')::boolean,e->>'context')
   on conflict(user_id,id) do update set heard_ms=excluded.heard_ms,coverage=excluded.coverage,reason=excluded.reason
   where cl_listening_events.username=excluded.username and cl_listening_events.track_id=excluded.track_id and cl_listening_events.duration_ms=excluded.duration_ms and excluded.heard_ms>=cl_listening_events.heard_ms and (cl_listening_events.reason='progress' or excluded.reason<>'progress');
 end loop;
 delete from cl_listening_events where user_id=u and played_at<now()-interval '90 days';
end $$;
revoke all on function public.cl_taste_update(jsonb),public.cl_record_listens(jsonb) from public,anon;
grant execute on function public.cl_taste_update(jsonb),public.cl_record_listens(jsonb) to authenticated;

create table public.cl_music_profiles (
 username text not null references public.sf_creators(username) on delete cascade,
 track_id text not null, audio_path text not null,
 profile jsonb not null default '{"version":"music-v1","tags":[]}',
 status text not null default 'pending' check(status in ('pending','processing','ready','failed')),
 attempts integer not null default 0, lease_until timestamptz,
 updated_at timestamptz not null default now(),
 primary key(username,track_id), check(pg_column_size(profile)<=32768)
);
alter table public.cl_music_profiles enable row level security;
revoke all on public.cl_music_profiles from public,anon,authenticated;
grant all on public.cl_music_profiles to service_role;
create function public.cl_enqueue_music() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if new.deleting or coalesce((new.data->>'reviewOnly')::boolean,false) then delete from cl_music_profiles where username=new.username; return new; end if;
 insert into cl_music_profiles(username,track_id,audio_path)
 select new.username,t->>'id',t->>'audio' from jsonb_array_elements(new.data->'tracks') t
 where t->'publication'->>'status'='published' and (t->>'likeCount')::numeric>=1000 and coalesce(t->>'audio','')<>''
 on conflict(username,track_id) do update set audio_path=excluded.audio_path,status='pending',attempts=0,profile='{"version":"music-v1","tags":[]}',updated_at=now()
 where cl_music_profiles.audio_path<>excluded.audio_path;
 delete from cl_music_profiles m where m.username=new.username and not exists(select 1 from jsonb_array_elements(new.data->'tracks') t where t->>'id'=m.track_id and t->'publication'->>'status'='published' and (t->>'likeCount')::numeric>=1000);
 return new;
end $$;
create trigger cl_music_import after insert or update of data,deleting on public.sf_creators for each row execute function cl_enqueue_music();
insert into cl_music_profiles(username,track_id,audio_path)
select c.username,t->>'id',t->>'audio' from sf_creators c cross join lateral jsonb_array_elements(c.data->'tracks') t
where not c.deleting and not coalesce((c.data->>'reviewOnly')::boolean,false) and t->'publication'->>'status'='published' and (t->>'likeCount')::numeric>=1000 and coalesce(t->>'audio','')<>'' on conflict do nothing;
-- Central policy is versioned and private; serving code only accepts bounded weights.
create table public.cl_recommendation_policy (id boolean primary key default true check(id), policy jsonb not null);
insert into cl_recommendation_policy values(true,'{"version":"recommendations-v1","popularity":0.4,"affinity":0.35,"context":0.15,"discovery":0.1,"exploreEvery":7}');
alter table public.cl_recommendation_policy enable row level security;
revoke all on public.cl_recommendation_policy from public,anon,authenticated;
grant all on public.cl_recommendation_policy to service_role;

-- Expiring claims make interrupted workers retryable without publishing stale
-- analysis after an audio replacement or creator deletion.
alter table public.cl_music_profiles add column lease_id uuid;
create function public.cl_claim_music(batch_size integer default 8) returns setof public.cl_music_profiles
language plpgsql security definer set search_path=public,pg_temp as $$
begin
 return query with ranked as (
   select m.username,m.track_id,row_number() over(partition by m.username order by (t->>'likeCount')::numeric desc) as position
   from cl_music_profiles m join sf_creators c on c.username=m.username
   cross join lateral jsonb_array_elements(c.data->'tracks') t
   where t->>'id'=m.track_id and t->>'audio'=m.audio_path and not c.deleting and not coalesce((c.data->>'reviewOnly')::boolean,false)
   and t->'publication'->>'status'='published' and (t->>'likeCount')::numeric>=1000
 ), selected as (
   select m.username,m.track_id from cl_music_profiles m join ranked r using(username,track_id)
   where m.attempts<3 and (m.status='pending' or m.status in ('processing','failed') and coalesce(m.lease_until,'1970-01-01')<now())
   order by r.position,m.updated_at,m.username limit greatest(1,least(batch_size,16)) for update of m skip locked
 ) update cl_music_profiles m set status='processing',attempts=m.attempts+1,lease_id=gen_random_uuid(),lease_until=now()+interval '15 minutes'
 from selected s where m.username=s.username and m.track_id=s.track_id returning m.*;
end $$;
create function public.cl_finish_music(artist text, song text, lease uuid, result jsonb) returns boolean
language plpgsql security definer set search_path=public,pg_temp as $$
declare changed integer;
begin
 if result is not null and (jsonb_typeof(result)<>'object' or pg_column_size(result)>32768) then raise exception 'Invalid analysis'; end if;
 update cl_music_profiles set profile=coalesce(result,profile),status=case when result is null then 'failed' else 'ready' end,
 lease_id=null,lease_until=case when result is null then now()+interval '6 hours' else null end,updated_at=now()
 where username=artist and track_id=song and lease_id=lease and status='processing' and lease_until>now();
 get diagnostics changed=row_count; return changed=1;
end $$;
revoke all on function public.cl_claim_music(integer),public.cl_finish_music(text,text,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.cl_claim_music(integer),public.cl_finish_music(text,text,uuid,jsonb) to service_role;
-- Retention applies to inactive accounts too, not just listeners who reopen.
create extension if not exists pg_cron;
select cron.schedule('coverlane-listening-retention','23 3 * * *', $job$delete from public.cl_listening_events where played_at < now()-interval '90 days'$job$);
