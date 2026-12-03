-- Terminal provider errors still incur a small real charge. Settle that charge
-- instead of permanently reserving the full run cap after clearing its job.
do $$
declare definition text; old_block text; new_block text;
begin
  definition=pg_get_functiondef('public.cl_sync_api(text,jsonb)'::regprocedure);
  old_block=$old$if coalesce((payload->>'terminal')::boolean,false) then
      update cl_sync_sources set job=null where username=target;
    end if;$old$;
  new_block=$new$if coalesce((payload->>'terminal')::boolean,false) then
      if src.job is not null and jsonb_typeof(payload->'cost')='number' then
        total=(payload->>'cost')::numeric;
        if total<0 or total>(src.job->>'maxCharge')::numeric+0.01 then raise exception 'Unexpected provider charge'; end if;
        update cl_sync_spend set amount=total,settled=true where id=(src.job->>'reservation')::uuid;
      end if;
      update cl_sync_sources set job=null where username=target;
    end if;$new$;
  if strpos(definition,old_block)=0 then raise exception 'Review sync failure definition before patching'; end if;
  execute replace(definition,old_block,new_block);
end;
$$;
