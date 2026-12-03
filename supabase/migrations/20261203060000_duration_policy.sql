-- Duration is a catalog eligibility rule, independent of owner moderation.
-- Keep short recordings and deletion tombstones private; never delete media here.
create or replace function public.cl_duration_eligible(track jsonb) returns boolean
language sql immutable set search_path=public,pg_temp as $$
  select case when jsonb_typeof(track->'duration')='number'
    then (track->>'duration')::numeric>=20 and (track->>'duration')::numeric<=14400 else false end;
$$;
revoke all on function public.cl_duration_eligible(jsonb) from public,anon,authenticated;
grant execute on function public.cl_duration_eligible(jsonb) to service_role;

create or replace function public.cl_engagement_eligible(owner_name text, track jsonb) returns boolean
language sql immutable set search_path=public,pg_temp as $$
  select owner_name='_bloodydrums_' or (case when jsonb_typeof(track->'likeCount')='number'
    then (track->>'likeCount')::numeric>=1000 else false end);
$$;
create or replace function public.cl_popularity(owner_name text, track jsonb) returns numeric
language sql immutable set search_path=public,pg_temp as $$
  select case when owner_name='_bloodydrums_' then coalesce((track->>'viewCount')::numeric,-1) else coalesce((track->>'likeCount')::numeric,-1) end;
$$;
revoke all on function public.cl_engagement_eligible(text,jsonb),public.cl_popularity(text,jsonb) from public,anon,authenticated;
grant execute on function public.cl_engagement_eligible(text,jsonb),public.cl_popularity(text,jsonb) to service_role;
update sf_creators c set data=data||jsonb_build_object('tracks',
  (select coalesce(jsonb_agg(t||jsonb_build_object('creatorUsername',c.username,'rankingMetric','views')),'[]') from jsonb_array_elements(c.data->'tracks') t)) where username='_bloodydrums_';

alter table public.cl_sync_candidates add column measured_duration numeric;
alter table public.cl_sync_candidates drop constraint cl_sync_candidates_status_check;
alter table public.cl_sync_candidates add constraint cl_sync_candidates_status_check check(status in ('pending','eligible','published','hidden','duration_excluded'));

-- Recorded audio duration takes precedence over the provider's video estimate.
update cl_sync_candidates c set measured_duration=(t.value->>'duration')::numeric
from sf_creators p, lateral jsonb_array_elements(p.data->'tracks') t
where p.username=c.username and t.value->>'id'=c.code and jsonb_typeof(t.value->'duration')='number';
update cl_sync_candidates set status='duration_excluded',last_error=null,failures=0
where status<>'hidden' and (
  measured_duration<20 or measured_duration>14400
  or (measured_duration is null and jsonb_typeof(metadata->'duration')='number' and (metadata->>'duration')::numeric>0 and (metadata->>'duration')::numeric<20)
);

do $$
declare definition text; old_block text; new_block text;
begin
  definition=pg_get_functiondef('public.cl_sync_api(text,jsonb)'::regprocedure);
  if strpos(definition,'state=case when existing')=0 then raise exception 'Review sync eligibility before patching'; end if;
  definition=replace(definition,'t.status<>''hidden''','t.status not in (''hidden'',''duration_excluded'')');
  old_block='when existing->>''audio'' is not null then ''published'' when reel_likes>=1000 and item->>''videoUrl'' is not null then ''eligible'' else ''pending'' end;';
  new_block='when coalesce((select measured_duration from cl_sync_candidates where username=target and code=reel_code),
          case when jsonb_typeof(item->''duration'')=''number'' and (item->>''duration'')::numeric>0 then (item->>''duration'')::numeric end)<20 then ''duration_excluded''
        when existing->>''audio'' is not null and not cl_duration_eligible(existing) then ''duration_excluded''
        when existing->>''audio'' is not null then ''published'' when reel_likes>=1000 and item->>''videoUrl'' is not null then ''eligible'' else ''pending'' end;';
  if strpos(definition,old_block)=0 then raise exception 'Review observation definition before patching'; end if;
  definition=replace(definition,old_block,new_block);
  definition=replace(definition, 'when reel_likes>=1000 and item->>''videoUrl'' is not null', 'when (target=''_bloodydrums_'' or reel_likes>=1000) and item->>''videoUrl'' is not null');
  definition=replace(definition,'''asset-plan'',''publish'',''candidate-failed''','''asset-plan'',''publish'',''candidate-failed'',''duration-excluded''');
  old_block='if action=''candidate-failed'' then';
  new_block='if action=''duration-excluded'' then
      if jsonb_typeof(payload->''duration'') is distinct from ''number'' or not ((payload->>''duration'')::numeric>0 and (payload->>''duration'')::numeric<20) then raise exception ''Invalid excluded duration''; end if;
      update cl_sync_candidates set status=''duration_excluded'',measured_duration=(payload->>''duration'')::numeric,last_error=null,failures=0 where username=target and code=reel_code;
      insert into cl_sync_events(username,kind,detail) values(target,''duration-excluded'',jsonb_build_object(''code'',reel_code,''duration'',payload->''duration''));return ''true'';
    end if;
    if action=''candidate-failed'' then';
  if strpos(definition,old_block)=0 then raise exception 'Review failure definition before patching'; end if;
  definition=replace(definition,old_block,new_block);
  definition=replace(definition,'(track->>''duration'')::numeric>0','(track->>''duration'')::numeric>=20');
  definition=replace(definition,'''policyVersion'',''likes-v2''','''policyVersion'',''likes-duration-v3''');
  definition=replace(definition,'set status=''published'',next_check_at','set measured_duration=(track->>''duration'')::numeric,status=''published'',next_check_at');
  definition=replace(definition,'or candidate.likes<1000 or candidate.likes is null','or (target<>''_bloodydrums_'' and (candidate.likes<1000 or candidate.likes is null))');
  definition=replace(definition,'reel_code=item->>''code'';','reel_code=item->>''code''; if target=''_bloodydrums_'' then item=item||jsonb_build_object(''creatorUsername'',target,''rankingMetric'',''views''); end if;');
  definition=replace(definition,'order by likes desc limit 10','order by cl_popularity(target,metadata) desc,code limit 10');
  definition=replace(definition,'(value->>''likeCount'')::bigint desc nulls last','cl_popularity(target,value) desc');
  definition=replace(definition,'''likeCount'',reel_likes,''likesCheckedAt'',now()', '''likeCount'',reel_likes,''viewCount'',item->''viewCount'',''likesCheckedAt'',now()');
  definition=replace(definition,'existing is not null and reel_likes is not null and state=''published''','existing is not null and (reel_likes is not null or target=''_bloodydrums_'') and state=''published''');
  execute definition;

  definition=pg_get_functiondef('public.sf_media_candidates(text,text)'::regprocedure);
  if strpos(definition,'''likeCount'', t->''likeCount''')=0 then raise exception 'Review media lookup before patching'; end if;
  execute replace(definition,'''likeCount'', t->''likeCount''','''duration'', t->''duration'', ''creatorUsername'', c.username, ''rankingMetric'', t->''rankingMetric'', ''viewCount'', t->''viewCount'', ''likeCount'', t->''likeCount''');

  -- Also protect creator republishing and playlist writes through the service RPC.
  definition=pg_get_functiondef('public.sf_api(text,text,jsonb)'::regprocedure);
  if strpos(definition,'(t->>''likeCount'')::numeric>=1000')=0 then raise exception 'Review creator publication definition'; end if;
  definition=replace(definition,'(t->>''likeCount'')::numeric>=1000','cl_engagement_eligible(actor,t) and cl_duration_eligible(t)');
  definition=replace(definition,'(value->>''likeCount'')::bigint desc nulls last','cl_popularity(actor,value) desc');
  execute definition;
end;
$$;
