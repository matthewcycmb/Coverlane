-- A direct recheck that crosses the threshold must publish in this run. Only
-- noneligible/missing results should wait for the next count refresh.
do $$
declare definition text; old_block text; new_block text;
begin
  definition=pg_get_functiondef('public.cl_sync_api(text,jsonb)'::regprocedure);
  old_block='where username=target and code in (select jsonb_array_elements_text(src.job->''codes''));';
  new_block='where username=target and status<>''eligible'' and code in (select jsonb_array_elements_text(src.job->''codes''));';
  if strpos(definition,old_block)=0 then raise exception 'Review candidate recheck definition before patching'; end if;
  definition=replace(definition,old_block,new_block);
  old_block='next_check_at=excluded.next_check_at,failures=0,last_error=null;';
  new_block='next_check_at=excluded.next_check_at,
          failures=case when cl_sync_candidates.status=''eligible'' and excluded.status=''eligible'' then cl_sync_candidates.failures else 0 end,
          last_error=case when cl_sync_candidates.status=''eligible'' and excluded.status=''eligible'' then cl_sync_candidates.last_error else null end;';
  if strpos(definition,old_block)=0 then raise exception 'Review candidate failure definition before patching'; end if;
  execute replace(definition,old_block,new_block);
end;
$$;
