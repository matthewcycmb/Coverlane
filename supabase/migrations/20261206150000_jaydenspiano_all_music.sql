-- Matthew requested Jayden's full music catalog on December 6. Preserve the
-- existing all-Reels exception and scope this addition to the canonical owner.
create or replace function public.cl_duration_eligible(owner_name text, track jsonb) returns boolean
language sql immutable set search_path=public,pg_temp as $$
  select case when owner_name in ('loo_pp10','jaydenspiano') then
    case when jsonb_typeof(track->'duration')='number'
      then (track->>'duration')::numeric>0 and (track->>'duration')::numeric<=14400 else false end
    else cl_duration_eligible(track) end;
$$;

do $$
declare definition text; rule record;
begin
  for rule in select * from (values
    ('public.cl_engagement_eligible(text,jsonb)',
      'owner_name in (''_bloodydrums_'',''loo_pp10'')',
      'owner_name in (''_bloodydrums_'',''loo_pp10'',''jaydenspiano'')'),
    ('public.cl_sync_api(text,jsonb)',
      'when target<>''loo_pp10'' and coalesce',
      'when target not in (''loo_pp10'',''jaydenspiano'') and coalesce'),
    ('public.cl_sync_api(text,jsonb)',
      'if target=''loo_pp10'' or jsonb_typeof',
      'if target in (''loo_pp10'',''jaydenspiano'') or jsonb_typeof')
  ) as rules(signature,old_sql,new_sql) loop
    definition=pg_get_functiondef(rule.signature::regprocedure);
    if strpos(definition,rule.old_sql)=0 then raise exception 'Review Jayden all-music integration: %',rule.signature; end if;
    execute replace(definition,rule.old_sql,rule.new_sql);
  end loop;
end $$;
