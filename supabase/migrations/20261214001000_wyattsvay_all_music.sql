-- Matthew explicitly requested all of Wyatt's public music Reels on Dec 13
-- (Vancouver). Preserve the upload wrappers and view-fallback rules, and add
-- the exception only to the canonical Instagram owner predicates.
do $$
declare definition text; rule record;
begin
  for rule in select * from (values
    ('public.cl_instagram_duration_eligible(text,jsonb)',
      'owner_name in (''loo_pp10'',''jaydenspiano'')',
      'owner_name in (''loo_pp10'',''jaydenspiano'',''wyattsvay'')'),
    ('public.cl_instagram_engagement_eligible(text,jsonb)',
      'owner_name in (''_bloodydrums_'',''loo_pp10'',''jaydenspiano'')',
      'owner_name in (''_bloodydrums_'',''loo_pp10'',''jaydenspiano'',''wyattsvay'')'),
    ('public.cl_sync_api(text,jsonb)',
      'when target not in (''loo_pp10'',''jaydenspiano'') and coalesce',
      'when target not in (''loo_pp10'',''jaydenspiano'',''wyattsvay'') and coalesce'),
    ('public.cl_sync_api(text,jsonb)',
      'if target in (''loo_pp10'',''jaydenspiano'') or jsonb_typeof',
      'if target in (''loo_pp10'',''jaydenspiano'',''wyattsvay'') or jsonb_typeof')
  ) as rules(signature,old_sql,new_sql) loop
    definition=pg_get_functiondef(rule.signature::regprocedure);
    if (length(definition)-length(replace(definition,rule.old_sql,'')))/length(rule.old_sql) <> 1
      then raise exception 'Review Wyatt all-music integration: %',rule.signature; end if;
    execute replace(definition,rule.old_sql,rule.new_sql);
  end loop;
end $$;
