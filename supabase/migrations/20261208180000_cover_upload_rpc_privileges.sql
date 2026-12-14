-- Match the existing creator-console RPC boundary: only the Edge service can
-- call these entry points. Their verified-caller checks need auth.users access,
-- which PostgREST's service_role intentionally does not have directly.
alter function public.cl_cover_upload_api(uuid,text,jsonb) security definer;
alter function public.cl_cover_upload_worker(text,jsonb) security definer;
revoke all on function public.cl_cover_upload_api(uuid,text,jsonb),public.cl_cover_upload_worker(text,jsonb) from public,anon,authenticated;
grant execute on function public.cl_cover_upload_api(uuid,text,jsonb),public.cl_cover_upload_worker(text,jsonb) to service_role;
