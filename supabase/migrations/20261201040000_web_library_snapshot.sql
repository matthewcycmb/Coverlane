-- One authenticated round trip avoids six competing requests on a cold load.
-- SECURITY INVOKER retains every table's owner-only row-level policies.
create or replace function public.cl_listener_library() returns jsonb
language sql stable security invoker set search_path=public,pg_temp as $$
 select jsonb_build_object(
  'profile', (select to_jsonb(p) from cl_profiles p where user_id=(select auth.uid())),
  'playlists', coalesce((select jsonb_agg(to_jsonb(p) order by created_at desc) from cl_playlists p where user_id=(select auth.uid())), '[]'::jsonb),
  'likes', coalesce((select jsonb_agg(track_id order by created_at desc) from cl_likes where user_id=(select auth.uid())), '[]'::jsonb),
  'follows', coalesce((select jsonb_agg(username order by created_at desc) from cl_follows where user_id=(select auth.uid())), '[]'::jsonb),
  'history', coalesce((select jsonb_agg(track_id order by played_at desc) from (select track_id,played_at from cl_history where user_id=(select auth.uid()) order by played_at desc limit 50) h), '[]'::jsonb),
  'searches', coalesce((select jsonb_agg(query order by searched_at desc) from (select query,searched_at from cl_searches where user_id=(select auth.uid()) order by searched_at desc limit 10) s), '[]'::jsonb)
 );
$$;
revoke all on function public.cl_listener_library() from public,anon;
grant execute on function public.cl_listener_library() to authenticated;
