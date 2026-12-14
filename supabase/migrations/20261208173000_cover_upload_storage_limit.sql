-- Match the existing media bucket and the project's standard 50 MiB limit.
-- No storage-plan upgrade is required to accept creator uploads.
alter table public.cl_cover_uploads drop constraint cl_cover_uploads_video_bytes_check;
alter table public.cl_cover_uploads add constraint cl_cover_uploads_video_bytes_check check(video_bytes between 1 and 52428800);
update storage.buckets set file_size_limit=52428800 where id='coverlane-uploads';
