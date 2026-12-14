-- Do not build a second binary JSON tree for the complete catalog. At production
-- size jsonb_agg takes >10s and exhausts the request deadline under concurrency.
-- JSON aggregation serializes each profile once and returns the same wire value;
-- keep this function's return type JSON (casting it to JSONB loses the benefit).
-- No snapshot/cache: edits, removals and rolling listener counts remain live.
create or replace function public.sf_catalog_read(actor text default null)
returns json language sql stable security invoker
set search_path = public, pg_temp as $$
  select coalesce(json_agg(c.data || jsonb_build_object(
    'deleting', c.deleting,
    'monthlyListeners', (select count(*) from sf_listeners l
      where l.username=c.username and l.played_at>now()-interval '30 days')
  )), '[]'::json)
  from sf_creators c where actor is null or c.username=actor;
$$;
revoke all on function public.sf_catalog_read(text) from public,anon,authenticated;
grant execute on function public.sf_catalog_read(text) to service_role;
notify pgrst, 'reload schema';
