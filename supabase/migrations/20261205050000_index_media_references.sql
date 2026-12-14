-- Media authorization must find referenced assets without decompressing every
-- creator's catalog on each video range request. This index contains references,
-- not publication decisions: the handler still checks current visibility/owner.
create or replace function public.sf_creator_media_files(profile jsonb)
returns text[] language sql immutable parallel safe set search_path = public, pg_temp as $$
  select coalesce(array_agg(distinct file) filter (where file is not null), '{}')
  from (
    select unnest(array[profile->>'avatar',profile->>'banner',
      profile->'overrides'->>'avatar',profile->'overrides'->>'banner',profile->'overrides'->>'playlistCover']) file
    union all select p->>'cover' from jsonb_array_elements(coalesce(profile->'creatorPlaylists','[]')) p
    union all select e.value->>'artwork' from jsonb_each(coalesce(profile->'trackEdits','{}')) e
    union all select unnest(array[t->>'audio',t->>'video',t->>'artwork'])
      from jsonb_array_elements(coalesce(profile->'tracks','[]')) t
  ) media_refs;
$$;
revoke all on function public.sf_creator_media_files(jsonb) from public,anon,authenticated;
grant execute on function public.sf_creator_media_files(jsonb) to service_role;

create index if not exists sf_creators_media_files_idx
  on public.sf_creators using gin (public.sf_creator_media_files(data));

-- Preserve the deployed publication/engagement projection, including receipt-
-- backed view-count exceptions. Replace only the expensive candidate predicate.
do $$ declare definition text; expected text=$predicate$from sf_creators c where c.username=owner_name
    or asset in (c.data->>'avatar',c.data->>'banner',c.data->'overrides'->>'avatar',c.data->'overrides'->>'banner',c.data->'overrides'->>'playlistCover')
    or c.data @> jsonb_build_object('creatorPlaylists',jsonb_build_array(jsonb_build_object('cover',asset)))
    or exists(select 1 from jsonb_each(coalesce(c.data->'trackEdits','{}')) e where e.value->>'artwork'=asset)
    or c.data @> jsonb_build_object('tracks',jsonb_build_array(jsonb_build_object('audio',asset)))
    or c.data @> jsonb_build_object('tracks',jsonb_build_array(jsonb_build_object('video',asset)))
    or c.data @> jsonb_build_object('tracks',jsonb_build_array(jsonb_build_object('artwork',asset)))$predicate$;
replacement text='from sf_creators c where c.username=owner_name or public.sf_creator_media_files(c.data) @> array[asset]';
begin
  definition=pg_get_functiondef('public.sf_media_candidates(text,text)'::regprocedure);
  if position(replacement in definition)>0 then return; end if;
  if position(expected in definition)=0 then raise exception 'Unexpected media lookup predicate; review migration before applying'; end if;
  execute replace(definition,expected,replacement);
end
$$;
revoke all on function public.sf_media_candidates(text,text) from public,anon,authenticated;
grant execute on function public.sf_media_candidates(text,text) to service_role;
analyze public.sf_creators;
