begin;
alter table public.cl_playlists add column if not exists cover_path text;
alter table public.cl_playlists add column if not exists cover_art jsonb;
alter table public.cl_playlists add column if not exists share_token uuid unique;
alter table public.cl_playlists add constraint playlist_cover_owner check (cover_path is null or cover_path like user_id::text || '/playlist-%');
alter table public.cl_playlists add constraint playlist_cover_art check (cover_art is null or (
 jsonb_typeof(cover_art)='object' and cover_art ?& array['color','symbol','title']
 and cover_art->>'color' ~ '^#[0-9a-fA-F]{6}$'
 and cover_art->>'symbol' in ('musical-notes','heart','moon','sparkles','headset')
 and length(cover_art->>'title') <= 60 and octet_length(cover_art::text)<1000));
create or replace function public.cl_share_playlist(playlist uuid, enabled boolean default true) returns uuid
language plpgsql security invoker set search_path=public,pg_temp as $$
declare token uuid;
begin
 update cl_playlists set share_token=case when enabled then coalesce(share_token,gen_random_uuid()) else null end
 where id=playlist and user_id=(select auth.uid()) returning share_token into token;
 if not found then raise exception 'Playlist not found'; end if;
 return token;
end $$;
revoke all on function public.cl_share_playlist(uuid,boolean) from public,anon;
grant execute on function public.cl_share_playlist(uuid,boolean) to authenticated;
-- Only an explicitly enabled, unguessable link reveals this limited snapshot.
-- No public SELECT policy is added to listener tables or the photo bucket.
create or replace function public.cl_shared_playlist(token uuid) returns jsonb
language sql stable security definer set search_path=public,pg_temp as $$
 select jsonb_build_object('name',p.name,'track_ids',p.track_ids,'cover_art',p.cover_art,'cover_path',p.cover_path,
  'owner',coalesce(u.display_name,'Listener'))
 from cl_playlists p left join cl_profiles u on u.user_id=p.user_id
 where p.share_token=token;
$$;
revoke all on function public.cl_shared_playlist(uuid) from public;
grant execute on function public.cl_shared_playlist(uuid) to anon,authenticated;
create or replace function public.cl_is_shared_cover(path text) returns boolean
language sql stable security definer set search_path=public,pg_temp as $$
 select exists(select 1 from cl_playlists where cover_path=path and share_token is not null);
$$;
revoke all on function public.cl_is_shared_cover(text) from public;
grant execute on function public.cl_is_shared_cover(text) to anon,authenticated;
create policy coverlane_shared_playlist_photos on storage.objects for select to anon,authenticated
 using(bucket_id='coverlane-listeners' and public.cl_is_shared_cover(name));
commit;
