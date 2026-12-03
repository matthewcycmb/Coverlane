begin;
alter table public.cl_onboarding add column if not exists playlist_draft jsonb not null default '{}' check(octet_length(playlist_draft::text)<=16000);
alter table public.cl_onboarding add column if not exists first_playlist_id uuid references public.cl_playlists(id) on delete set null;
grant insert(playlist_draft), update(playlist_draft) on public.cl_onboarding to authenticated;
create or replace function public.cl_prepare_first_playlist(details jsonb) returns uuid
language plpgsql security definer set search_path=public,pg_temp as $$
declare uid uuid:=auth.uid(); playlist_id uuid; title text:=trim(details->>'name'); songs text[];
begin
 if uid is null or not exists(select 1 from auth.users where id=uid and email_confirmed_at is not null) then raise exception 'Verify your email first'; end if;
 perform pg_advisory_xact_lock(hashtextextended(uid::text,0));
 if title is null or length(title) not between 1 and 60 then raise exception 'Give your playlist a name'; end if;
 if jsonb_typeof(details->'tracks') is distinct from 'array' or jsonb_array_length(details->'tracks')>100 then raise exception 'Choose up to 100 songs'; end if;
 select array_agg(key order by ordinal) into songs from (
   select key,min(ordinal) ordinal from jsonb_array_elements_text(details->'tracks') with ordinality input(key,ordinal)
   where exists(select 1 from sf_creators c cross join lateral jsonb_array_elements(c.data->'tracks') t
     where c.username=split_part(key,'/',1) and t->>'id'=split_part(key,'/',2) and not c.deleting
     and not coalesce((c.data->>'reviewOnly')::boolean,false) and coalesce((t->>'likeCount')::bigint,0)>=1000
     and coalesce(t#>>'{publication,status}','published')='published' and coalesce(t->>'audio','')<>'')
   group by key
 ) valid;
 if coalesce(cardinality(songs),0)<3 then raise exception 'Add at least 3 available songs'; end if;
 select p.id into playlist_id from cl_onboarding o join cl_playlists p on p.id=o.first_playlist_id and p.user_id=uid where o.user_id=uid;
 if playlist_id is null then insert into cl_playlists(user_id,name,track_ids) values(uid,title,songs) returning id into playlist_id;
 else update cl_playlists set name=title,track_ids=songs where id=playlist_id and user_id=uid; end if;
 insert into cl_onboarding(user_id,first_playlist_id,playlist_draft,step) values(uid,playlist_id,jsonb_build_object('name',title,'tracks',songs),'ready')
 on conflict(user_id) do update set first_playlist_id=excluded.first_playlist_id,playlist_draft=excluded.playlist_draft,step='ready';
 return playlist_id;
end $$;
revoke all on function public.cl_prepare_first_playlist(jsonb) from public,anon;
grant execute on function public.cl_prepare_first_playlist(jsonb) to authenticated;
create or replace function public.cl_complete_onboarding(details jsonb) returns jsonb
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
    where x in ('acoustic','electric','pop','indie','rnb','remixes','chill','rock','piano','guitar','remix','late','mashup');
  insert into cl_profiles(user_id,display_name) values(uid,display) on conflict(user_id) do update set display_name=excluded.display_name;
  insert into cl_follows(user_id,username) select uid,unnest(artist_names) on conflict do nothing;
  select coalesce(array_agg(k),'{}') into track_keys from (
    select c.username||'/'||(t.value->>'id') k, row_number() over(partition by c.username order by coalesce((t.value->>'likeCount')::bigint,0) desc) rank
    from sf_creators c cross join lateral jsonb_array_elements(c.data->'tracks') t
    where c.username=any(artist_names) and coalesce((t.value->>'likeCount')::bigint,0)>=1000
      and coalesce(t.value#>>'{publication,status}','published')='published' and coalesce(t.value->>'audio','')<>''
  ) songs where rank<=15;
  select p.id into mix_id from cl_onboarding o join cl_playlists p on p.id=o.first_playlist_id and p.user_id=uid where o.user_id=uid;
  if mix_id is null then
    insert into cl_playlists(user_id,name,track_ids) values(uid,'Your first mix',track_keys) returning id into mix_id;
  end if;
  insert into cl_onboarding(user_id,birthday,gender,marketing,terms_version,artists,sounds,notification_status,step,completed_at)
    values(uid,dob,details->>'gender',coalesce((details->>'marketing')::boolean,false),'2026-11-30',artist_names,sound_names,coalesce(details->>'notificationStatus','undetermined'),'complete',now())
    on conflict(user_id) do update set birthday=excluded.birthday,gender=excluded.gender,marketing=excluded.marketing,terms_version=excluded.terms_version,artists=excluded.artists,sounds=excluded.sounds,notification_status=excluded.notification_status,step='complete',completed_at=now();
  return jsonb_build_object('ok',true,'playlistId',mix_id);
end $$;
revoke all on function public.cl_complete_onboarding(jsonb) from public,anon;
grant execute on function public.cl_complete_onboarding(jsonb) to authenticated;

commit;
