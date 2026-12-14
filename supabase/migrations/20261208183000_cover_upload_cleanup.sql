-- Preserve cleanup work when an account/profile deletion cascades its jobs.
create table public.cl_cover_upload_garbage (
  bucket text not null check(bucket in ('coverlane-uploads','songify-media')),
  path text not null,
  due_at timestamptz not null default now()+interval '3 hours',
  primary key(bucket,path)
);
alter table public.cl_cover_upload_garbage enable row level security;
revoke all on public.cl_cover_upload_garbage from public,anon,authenticated;
grant all on public.cl_cover_upload_garbage to service_role;
create function public.cl_cover_upload_deleted() returns trigger
language plpgsql security definer set search_path=public,pg_temp as $$
declare stem text; suffix text;
begin
  insert into cl_cover_upload_garbage(bucket,path) values
    ('coverlane-uploads',old.user_id||'/'||old.id||'/video'),
    ('coverlane-uploads',old.user_id||'/'||old.id||'/image') on conflict do nothing;
  -- Published tracks belong to the creator catalog and follow its existing
  -- deletion flow. Unpublished outputs cannot be referenced publicly.
  if old.status<>'published' then
    stem=old.username||'-upload-'||replace(old.id::text,'-','');
    foreach suffix in array array['m4a','mp4','jpg'] loop
      insert into cl_cover_upload_garbage(bucket,path) values('songify-media',stem||'.'||suffix) on conflict do nothing;
    end loop;
  end if;
  return old;
end $$;
revoke all on function public.cl_cover_upload_deleted() from public,anon,authenticated;
create trigger cl_cover_upload_delete_cleanup before delete on public.cl_cover_uploads for each row execute function public.cl_cover_upload_deleted();
