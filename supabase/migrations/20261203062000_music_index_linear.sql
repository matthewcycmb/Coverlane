-- Large creator publication must stay within the API statement timeout.
-- Compute eligibility once, including duration and creator-specific policy.
-- The former correlated delete re-expanded/decompressed the complete playlist
-- for every analysis row, making a 450-track publication exceed eight seconds.
create or replace function public.cl_enqueue_music() returns trigger
language plpgsql security definer set search_path=public,pg_temp as $$
declare eligible_tracks jsonb; eligible_ids text[];
begin
 if new.deleting or coalesce((new.data->>'reviewOnly')::boolean,false) then
  delete from cl_music_profiles where username=new.username;
  return new;
 end if;

 select coalesce(jsonb_agg(t),'[]'::jsonb),coalesce(array_agg(t->>'id'),array[]::text[])
 into eligible_tracks,eligible_ids
 from jsonb_array_elements(new.data->'tracks') t
 where t->'publication'->>'status'='published'
   and cl_engagement_eligible(new.username,t) and cl_duration_eligible(t)
   and coalesce(t->>'audio','')<>'';

 insert into cl_music_profiles(username,track_id,audio_path)
 select new.username,t->>'id',t->>'audio' from jsonb_array_elements(eligible_tracks) t
 on conflict(username,track_id) do update
 set audio_path=excluded.audio_path,status='pending',attempts=0,
     profile='{"version":"music-v1","tags":[]}',updated_at=now()
 where cl_music_profiles.audio_path<>excluded.audio_path;

 delete from cl_music_profiles m
 where m.username=new.username and not exists (
  select 1 from unnest(eligible_ids) eligible(id) where eligible.id=m.track_id
 );
 return new;
end $$;
