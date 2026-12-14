-- Matthew explicitly requested all of @loo_pp10's Reels on December 6.
-- Use the canonical creator, never an editable track flag, for this exception.
create or replace function public.cl_duration_eligible(owner_name text, track jsonb) returns boolean
language sql immutable set search_path=public,pg_temp as $$
  select case when owner_name='loo_pp10' then
    case when jsonb_typeof(track->'duration')='number'
      then (track->>'duration')::numeric>0 and (track->>'duration')::numeric<=14400 else false end
    else cl_duration_eligible(track) end;
$$;
revoke all on function public.cl_duration_eligible(text,jsonb) from public,anon,authenticated;
grant execute on function public.cl_duration_eligible(text,jsonb) to service_role;

do $$
declare definition text; rule record;
begin
  definition=pg_get_functiondef('public.cl_engagement_eligible(text,jsonb)'::regprocedure);
  if strpos(definition,'owner_name=''_bloodydrums_''')=0 then raise exception 'Review existing engagement policy'; end if;
  execute replace(definition,'owner_name=''_bloodydrums_''','owner_name in (''_bloodydrums_'',''loo_pp10'')');

  for rule in select * from (values
    ('public.cl_sync_api(text,jsonb)',
     'when coalesce((select measured_duration from cl_sync_candidates where username=target and code=reel_code),',
     'when target<>''loo_pp10'' and coalesce((select measured_duration from cl_sync_candidates where username=target and code=reel_code),'),
    ('public.cl_sync_api(text,jsonb)', 'cl_duration_eligible(existing)', 'cl_duration_eligible(target,existing)'),
    ('public.cl_sync_api(text,jsonb)',
     'not coalesce((track->>''duration'')::numeric>=20 and (track->>''duration'')::numeric<=14400,false)',
     'not cl_duration_eligible(target,track)'),
    ('public.cl_sync_api(text,jsonb)',
     'if jsonb_typeof(payload->''duration'') is distinct from ''number''',
     'if target=''loo_pp10'' or jsonb_typeof(payload->''duration'') is distinct from ''number'''),
    ('public.sf_api(text,text,jsonb)', 'cl_duration_eligible(t)', 'cl_duration_eligible(actor,t)'),
    ('public.cl_record_listens(jsonb)', 'cl_duration_eligible(t)', 'cl_duration_eligible(c.username,t)'),
    ('public.cl_enqueue_music()', 'cl_duration_eligible(t)', 'cl_duration_eligible(new.username,t)'),
    ('public.cl_claim_music(integer)', 'cl_duration_eligible(t)', 'cl_duration_eligible(c.username,t)'),
    ('public.cl_prepare_first_playlist(jsonb)', 'cl_duration_eligible(t)', 'cl_duration_eligible(c.username,t)'),
    ('public.cl_complete_onboarding(jsonb)', 'cl_duration_eligible(t.value)', 'cl_duration_eligible(c.username,t.value)'),
    ('public.cl_record_web_listener(text,text,text,text)', 'cl_duration_eligible(t)', 'cl_duration_eligible(creator,t)')
  ) as rules(signature,old_sql,new_sql) loop
    definition=pg_get_functiondef(rule.signature::regprocedure);
    if strpos(definition,rule.old_sql)=0 then raise exception 'Review all-Reels integration: %',rule.signature; end if;
    execute replace(definition,rule.old_sql,rule.new_sql);
  end loop;
end $$;
