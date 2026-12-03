-- Media requests need only the profiles/tracks referencing one file, not the
-- full catalog (including listener counts and every track's caption).
create or replace function public.sf_media_candidates(asset text, owner_name text default null)
returns jsonb language sql stable set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'username', c.username, 'deleting', c.deleting,
    'reviewOnly', c.data->'reviewOnly',
    'avatar', c.data->'avatar', 'banner', c.data->'banner',
    'overrides', jsonb_build_object('avatar', c.data->'overrides'->'avatar', 'banner', c.data->'overrides'->'banner'),
    'tracks', coalesce((select jsonb_agg(jsonb_build_object(
      'audio', t->'audio', 'video', t->'video', 'artwork', t->'artwork',
      'likeCount', t->'likeCount', 'publication', t->'publication'
    )) from jsonb_array_elements(coalesce(c.data->'tracks', '[]')) t
      where asset in (t->>'audio', t->>'video', t->>'artwork')), '[]')
  )), '[]')
  from public.sf_creators c
  where c.username = owner_name
    or asset in (c.data->>'avatar', c.data->>'banner', c.data->'overrides'->>'avatar', c.data->'overrides'->>'banner')
    or c.data @> jsonb_build_object('tracks', jsonb_build_array(jsonb_build_object('audio', asset)))
    or c.data @> jsonb_build_object('tracks', jsonb_build_array(jsonb_build_object('video', asset)))
    or c.data @> jsonb_build_object('tracks', jsonb_build_array(jsonb_build_object('artwork', asset)));
$$;
revoke all on function public.sf_media_candidates(text,text) from public, anon, authenticated;
grant execute on function public.sf_media_candidates(text,text) to service_role;
