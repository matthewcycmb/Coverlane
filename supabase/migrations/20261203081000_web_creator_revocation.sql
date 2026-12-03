-- Only the service role can execute this function. It needs narrowly scoped
-- definer access to auth.users to validate verified identities and bind grants;
-- do not grant the service role direct access to the private auth table.
alter function public.cl_web_creator_access(uuid,text,text,jsonb) security definer;
revoke all on function public.cl_web_creator_access(uuid,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.cl_web_creator_access(uuid,text,text,jsonb) to service_role;

-- The existing operator revoke command also revokes new website email grants.
do $$ declare definition text; expected text=$s$elsif action='revoke' then$s$;
begin
  select pg_get_functiondef('public.cl_creator_access(text,jsonb)'::regprocedure) into definition;
  if position(expected in definition)=0 then raise exception 'Unexpected creator revoke implementation'; end if;
  execute replace(definition,expected,expected || $s$
    delete from cl_creator_grants where username=payload->>'username';
    insert into cl_creator_audit(username,action) values(payload->>'username','operator_revoke');$s$);
end $$;
