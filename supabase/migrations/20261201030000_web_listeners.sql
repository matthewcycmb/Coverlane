begin;
create table if not exists public.cl_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade default auth.uid(),
  display_name text not null default 'Listener' check(length(display_name) between 1 and 80),
  bio text not null default '' check(length(bio)<=500),
  avatar_path text, banner_path text,
  theme text not null default 'dark' check(theme in ('dark','light','system')),
  created_at timestamptz not null default now(),
  constraint avatar_owner check(avatar_path is null or avatar_path like user_id::text || '/%'),
  constraint banner_owner check(banner_path is null or banner_path like user_id::text || '/%')
);
create table if not exists public.cl_playlists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  name text not null check(length(trim(name)) between 1 and 100),
  description text not null default '' check(length(description)<=500),
  track_ids text[] not null default '{}' check(cardinality(track_ids)<=1000),
  created_at timestamptz not null default now()
);
create index if not exists cl_playlists_user on public.cl_playlists(user_id);
create table if not exists public.cl_likes (
 user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
 track_id text not null check(length(track_id) between 1 and 100),
 created_at timestamptz not null default now(), primary key(user_id,track_id)
);
create table if not exists public.cl_follows (
 user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
 username text not null check(username ~ '^[a-zA-Z0-9._]{1,30}$'),
 created_at timestamptz not null default now(), primary key(user_id,username)
);
create table if not exists public.cl_history (
 user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
 track_id text not null check(length(track_id) between 1 and 100),
 played_at timestamptz not null default now(), primary key(user_id,track_id)
);
create table if not exists public.cl_searches (
 user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
 query text not null check(length(trim(query)) between 1 and 150),
 searched_at timestamptz not null default now(), primary key(user_id,query)
);
-- Every listener row is private. Neither an anonymous request nor another
-- authenticated listener can read, insert, update or delete it.
do $$ declare t text; begin
 foreach t in array array['cl_profiles','cl_playlists','cl_likes','cl_follows','cl_history','cl_searches'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from anon',t);
  execute format('grant select, insert, update, delete on public.%I to authenticated',t);
  execute format('grant all on public.%I to service_role',t);
  if not exists(select 1 from pg_policies where schemaname='public' and tablename=t and policyname='own_listener_rows') then
   execute format('create policy own_listener_rows on public.%I for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)',t);
  end if;
 end loop;
end $$;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('coverlane-listeners','coverlane-listeners',false,2097152,array['image/jpeg','image/png','image/webp'])
 on conflict(id) do nothing;
create policy coverlane_own_photos on storage.objects for all to authenticated
 using(bucket_id='coverlane-listeners' and (storage.foldername(name))[1]=(select auth.uid())::text)
 with check(bucket_id='coverlane-listeners' and (storage.foldername(name))[1]=(select auth.uid())::text);
commit;
-- Atomic song membership updates preserve simultaneous edits on other devices.
create or replace function public.cl_playlist_track(playlist uuid, track text, adding boolean) returns void
language plpgsql security invoker set search_path=public,pg_temp as $$
begin
 if length(track) not between 1 and 100 then raise exception 'Invalid song'; end if;
 update public.cl_playlists set track_ids=case
  when adding and not track=any(track_ids) then array_append(track_ids,track)
  when not adding then array_remove(track_ids,track) else track_ids end
 where id=playlist and user_id=(select auth.uid());
 if not found then raise exception 'Playlist not found'; end if;
end $$;
revoke all on function public.cl_playlist_track(uuid,text,boolean) from public,anon;
grant execute on function public.cl_playlist_track(uuid,text,boolean) to authenticated;
