insert into auth.users(id,email,email_confirmed_at) values
('c0080000-1111-4111-8111-000000000001','upload-owner@example.invalid',now()),
('c0080000-1111-4111-8111-000000000002','upload-other@example.invalid',now());
insert into sf_creators(username,data) values
('qa_cover_upload','{"username":"qa_cover_upload","name":"QA cover","tracks":[]}'),
('qa_cover_other','{"username":"qa_cover_other","tracks":[]}');
insert into cl_creator_grants(username,email,user_id,claimed_at) values
('qa_cover_upload','upload-owner@example.invalid','c0080000-1111-4111-8111-000000000001',now());
set local role service_role;
do $$ declare
  owner uuid='c0080000-1111-4111-8111-000000000001'; other uuid='c0080000-1111-4111-8111-000000000002';
  id uuid='c0080000-2222-4222-8222-000000000001'; j jsonb; claimed jsonb; track jsonb; p jsonb; item text;
  body jsonb=jsonb_build_object('id',id,'username','qa_cover_upload','title','New Cover','originalArtist','Original artist','rightsConfirmed',true,'videoBytes',100,'imageBytes',20,'videoType','video/mp4','imageType','image/jpeg');
begin
  begin perform cl_cover_upload_api(other,'create',body); raise exception 'Non-owner accepted'; exception when insufficient_privilege then null; end;
  begin perform cl_cover_upload_api(owner,'create',body||'{"username":"qa_cover_other"}'); raise exception 'Cross-creator upload accepted'; exception when insufficient_privilege then null; end;
  j=cl_cover_upload_api(owner,'create',body); if j->>'status'<>'uploading' then raise exception 'Wrong initial state'; end if;
  perform cl_cover_upload_api(owner,'create',body);
  if (select count(*) from cl_cover_uploads where user_id=owner)<>1 then raise exception 'Duplicate create'; end if;
  if cl_cover_upload_api(other,'list')<>'[]'::jsonb then raise exception 'Cross-user list leak'; end if;
  begin perform cl_cover_upload_api(owner,'complete',jsonb_build_object('id',id)); raise exception 'Incomplete upload queued'; exception when invalid_parameter_value then null; end;
  insert into storage.objects(bucket_id,name,metadata) values
    ('coverlane-uploads',owner||'/'||id||'/video','{"size":100,"mimetype":"video/mp4"}'),
    ('coverlane-uploads',owner||'/'||id||'/image','{"size":20,"mimetype":"image/jpeg"}');
  j=cl_cover_upload_api(owner,'complete',jsonb_build_object('id',id));
  if j->>'status'<>'queued' then raise exception 'Files did not queue'; end if;
  perform cl_cover_upload_api(owner,'complete',jsonb_build_object('id',id));
  claimed=cl_cover_upload_worker('claim');
  if claimed->>'id'<>id::text or claimed->>'status'<>'processing' then raise exception 'Claim failed'; end if;
  if cl_cover_upload_worker('claim')<>'null'::jsonb then raise exception 'Worker claimed same job twice'; end if;
  track=jsonb_build_object('duration',12,'audio','qa_cover_upload-upload-c0080000222242228222000000000001.m4a',
    'video','qa_cover_upload-upload-c0080000222242228222000000000001.mp4','artwork','qa_cover_upload-upload-c0080000222242228222000000000001.jpg','bytes',50);
  begin perform cl_cover_upload_worker('publish',jsonb_build_object('id',id,'lease',gen_random_uuid(),'track',track)); raise exception 'Stale lease published'; exception when insufficient_privilege then null; end;
  begin perform cl_cover_upload_worker('publish',jsonb_build_object('id',id,'lease',claimed->>'lease','track',track)); raise exception 'Missing processed files published'; exception when invalid_parameter_value then null; end;
  foreach item in array array[track->>'audio',track->>'video',track->>'artwork'] loop
    insert into storage.objects(bucket_id,name,metadata) values('songify-media',item,'{"size":50}');
  end loop;
  perform cl_cover_upload_api(owner,'device','{"token":"ExponentPushToken[upload_owner_test]"}');
  perform cl_cover_upload_worker('publish',jsonb_build_object('id',id,'lease',claimed->>'lease','track',track));
  perform cl_cover_upload_worker('publish',jsonb_build_object('id',id,'lease',claimed->>'lease','track',track));
  select data into p from sf_creators where username='qa_cover_upload';
  if jsonb_array_length(p->'tracks')<>1 or (select count(*) from cl_cover_push where upload_id=id)<>1 then raise exception 'Duplicate publication or notification'; end if;
  track=p->'tracks'->0;
  if not cl_duration_eligible('qa_cover_upload',track) or not cl_engagement_eligible('qa_cover_upload',track) then raise exception 'Manual cover blocked by Instagram rules'; end if;
  if cl_engagement_eligible('qa_cover_other',track) then raise exception 'Forged canonical owner bypass'; end if;
  if cl_engagement_eligible('qa_cover_upload',track-'uploadId') then raise exception 'Incomplete provenance bypass'; end if;
  if cl_duration_eligible('qa_cover_upload','{"duration":12,"likeCount":2000}') or cl_engagement_eligible('qa_cover_upload','{"duration":30,"likeCount":0}') then raise exception 'Instagram eligibility changed'; end if;
  if not cl_engagement_eligible('loo_pp10','{}') or not cl_duration_eligible('jaydenspiano','{"duration":12}') then raise exception 'Existing creator exceptions changed'; end if;
  p=sf_media_candidates(track->>'audio','qa_cover_upload');
  if p->0->'tracks'->0->>'source'<>'upload' then raise exception 'Media provenance stripped'; end if;
  perform sf_api('import','qa_cover_upload','{"username":"qa_cover_upload","tracks":[]}');
  if (select jsonb_array_length(data->'tracks') from sf_creators where username='qa_cover_upload')<>1 then raise exception 'Instagram import erased upload'; end if;
  perform cl_cover_upload_api(owner,'device','{"token":"ExponentPushToken[upload_owner_test]"}');
  perform cl_cover_upload_api(other,'device','{"token":"ExponentPushToken[upload_owner_test]"}');
  if cl_cover_upload_worker('push-claim')<>'[]'::jsonb then raise exception 'Push sent to switched account'; end if;
  -- A second upload loses its grant before publication.
  id='c0080000-2222-4222-8222-000000000002';
  perform cl_cover_upload_api(owner,'create',body||jsonb_build_object('id',id));
  update cl_cover_uploads set status='queued' where cl_cover_uploads.id='c0080000-2222-4222-8222-000000000002';
  claimed=cl_cover_upload_worker('claim');
  delete from cl_creator_grants where username='qa_cover_upload';
  begin perform cl_cover_upload_worker('publish',jsonb_build_object('id',id,'lease',claimed->>'lease','track',track)); raise exception 'Revoked owner published'; exception when insufficient_privilege then null; end;
  delete from cl_cover_uploads where cl_cover_uploads.id='c0080000-2222-4222-8222-000000000002';
  if (select count(*) from cl_cover_upload_garbage where path like '%c0080000-2222-4222-8222-000000000002%' or path like '%c0080000222242228222000000000002%')<>5 then raise exception 'Deleted job lost cleanup work'; end if;
end $$;
reset role;
set local role authenticated;
do $$ begin
  begin perform cl_cover_upload_api('c0080000-1111-4111-8111-000000000001','list'); raise exception 'Privileged API directly callable'; exception when insufficient_privilege then null; end;
  begin perform cl_cover_upload_worker('claim'); raise exception 'Worker directly callable'; exception when insufficient_privilege then null; end;
  begin perform * from cl_cover_uploads; raise exception 'Upload table exposed'; exception when insufficient_privilege then null; end;
end $$;
reset role;
