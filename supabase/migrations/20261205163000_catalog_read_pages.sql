-- Keep both PostgreSQL and PostgREST response memory bounded. The API otherwise
-- holds several copies of the complete catalog for every concurrent visitor.
-- Cursor pagination also avoids the Data API's default row limit as we grow.
create or replace function public.sf_catalog_page(actor text default null, after_name text default null)
returns json language sql stable security invoker
set search_path = public, pg_temp as $$
  select coalesce(json_agg(json_build_object(
    'cursor', c.username,
    'profile', c.data || jsonb_build_object(
      'deleting', c.deleting,
      'monthlyListeners', (select count(*) from sf_listeners l
        where l.username=c.username and l.played_at>now()-interval '30 days')
    )
  ) order by c.username), '[]'::json)
  from (
    select username, data, deleting from sf_creators
    where (actor is null or username=actor) and (after_name is null or username>after_name)
    order by username limit 20
  ) c;
$$;
revoke all on function public.sf_catalog_page(text,text) from public,anon,authenticated;
grant execute on function public.sf_catalog_page(text,text) to service_role;
notify pgrst, 'reload schema';
