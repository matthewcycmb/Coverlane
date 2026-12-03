-- A date-filtered `no_items` result is ambiguous. Permit a durable, budgeted
-- latest-Reel probe before advancing the discovery watermark.
do $$
declare definition text;
begin
  definition=pg_get_functiondef('public.cl_sync_api(text,jsonb)'::regprocedure);
  if strpos(definition,'''discover'',''recheck''')=0 then raise exception 'Review sync job definition before patching'; end if;
  definition=replace(definition,'''discover'',''recheck''','''discover'',''recheck'',''probe''');
  definition=replace(definition,'if src.job->>''kind''=''discover'' then','if src.job->>''kind'' in (''discover'',''probe'') then');
  definition=replace(definition,'candidate.metadata-''code''-''videoUrl''-''artist''','candidate.metadata-''code''-''videoUrl''-''audioUrl''-''artist''');
  execute definition;
end;
$$;

create or replace function public.cl_merge_import_tracks(previous jsonb, incoming jsonb) returns jsonb
language sql stable set search_path=public,pg_temp as $$
  with merged as (
    select coalesce(n.value,o.value) ||
      case when o.value->'publication' ? 'reviewedAt' or o.value->'publication'->>'status' in ('hidden','deleted')
        then jsonb_build_object('publication',o.value->'publication') else '{}'::jsonb end ||
      case when coalesce((o.value->>'likesCheckedAt')::timestamptz,'-infinity')>coalesce((n.value->>'likesCheckedAt')::timestamptz,'-infinity')
        then jsonb_build_object('likeCount',o.value->'likeCount','likesCheckedAt',o.value->'likesCheckedAt') else '{}'::jsonb end as value
    from jsonb_array_elements(coalesce(previous,'[]')) o
    full join jsonb_array_elements(coalesce(incoming,'[]')) n on n.value->>'id'=o.value->>'id'
  ) select coalesce(jsonb_agg(value order by (value->>'likeCount')::bigint desc nulls last,value->>'publishedAt' desc,value->>'id'),'[]') from merged;
$$;
