-- Lower the publication threshold to 9,000 verified likes; retain ownership and deletion protection.
create or replace function public.sf_api(action text, actor text default null, payload jsonb default '{}') returns jsonb
language plpgsql set search_path = public, pg_temp as $$
declare p jsonb; old jsonb; credential record; deleted boolean; n integer; result jsonb; ts timestamptz;
begin
  if action = 'catalog' then
    select coalesce(jsonb_agg(data || jsonb_build_object('deleting', deleting, 'monthlyListeners',
      (select count(*) from sf_listeners l where l.username=c.username and l.played_at>now()-interval '30 days'))), '[]')
      into result from sf_creators c where actor is null or username=actor;
    return result;
  elsif action = 'session' then
    select c.username, c.expires_at, p.deleting into credential from sf_credentials c join sf_creators p using(username)
      where secret_hash=payload->>'hash' and kind='session' and expires_at>now();
    if not found then return null; end if;
    return jsonb_build_object('username',credential.username,'expiresAt',extract(epoch from credential.expires_at)*1000,'deleting',credential.deleting);
  elsif action = 'limit' then
    delete from sf_limits where expires_at<now();
    insert into sf_limits values(payload->>'key',1,now()+make_interval(secs => (payload->>'seconds')::int))
      on conflict(key) do update set count=sf_limits.count+1 returning count into n;
    return to_jsonb(n <= (payload->>'max')::int);
  elsif action = 'claim' then
    delete from sf_credentials where secret_hash=payload->>'inviteHash' and kind='invite' and expires_at>now()
      and exists(select 1 from sf_creators c where c.username=sf_credentials.username and not c.deleting)
      returning * into credential;
    if not found then
      -- A dedicated demonstration account can be signed into repeatedly by
      -- App Review. It has no access to any other creator's profile or media.
      select c.* into credential from sf_credentials c join sf_creators p using(username)
        where c.secret_hash=payload->>'inviteHash' and c.kind='review' and c.expires_at>now()
          and not p.deleting and p.data->>'reviewOnly'='true';
      if not found then return null; end if;
    end if;
    ts=now()+interval '30 days';
    insert into sf_credentials values(payload->>'sessionHash',credential.username,'session',ts);
    return jsonb_build_object('username',credential.username,'expiresAt',extract(epoch from ts)*1000);
  elsif action = 'logout' then
    delete from sf_credentials where secret_hash=payload->>'hash' and kind='session'; return 'true';
  elsif action = 'report' then
    insert into sf_reports(username,track_id,reason) values(payload->>'username',payload->>'trackId',payload->>'reason'); return 'true';
  elsif action = 'import' then
    if exists(select 1 from sf_deleted_creators where username_hash=encode(sha256(convert_to(actor,'UTF8')),'hex')) then
      raise exception 'Creator opted out of Songify' using errcode='P0001';
    end if;
    insert into sf_creators(username,data) values(actor,payload) on conflict(username) do nothing;
    select data,deleting into old,deleted from sf_creators where username=actor for update;
    if deleted then raise exception 'Creator deletion is in progress'; end if;
    -- Retain owner profile edits and explicit publication decisions across syncs.
    p=payload || jsonb_build_object('overrides',coalesce(old->'overrides','{}'),'creatorPlaylists',coalesce(old->'creatorPlaylists','[]'));
    select coalesce(jsonb_agg(case when previous.value->'publication' ? 'reviewedAt'
      then incoming.value || jsonb_build_object('publication',previous.value->'publication') else incoming.value end),'[]') into result
      from jsonb_array_elements(payload->'tracks') incoming
      left join lateral (select value from jsonb_array_elements(old->'tracks') where value->>'id'=incoming.value->>'id' limit 1) previous on true;
    -- Retain deletion tombstones even if an upstream snapshot omits that Reel.
    -- A later full reimport must never resurrect an owner's deleted song.
    select result || coalesce(jsonb_agg(previous.value),'[]') into result
      from jsonb_array_elements(old->'tracks') previous
      where previous.value->'publication'->>'status'='deleted'
        and not exists(select 1 from jsonb_array_elements(payload->'tracks') incoming where incoming.value->>'id'=previous.value->>'id');
    update sf_creators set data=p || jsonb_build_object('tracks',result) where username=actor;
    return 'true';
  end if;

  select data,deleting into p,deleted from sf_creators where username=actor for update;
  if not found then raise exception 'Creator not found'; end if;
  if deleted and action not in ('delete-start','delete-finish') then raise exception 'Creator deletion is in progress'; end if;
  if action = 'listen' then
    if not exists(select 1 from jsonb_array_elements(p->'tracks') t where t->>'id'=payload->>'trackId' and t->'publication'->>'status'='published') then raise exception 'Track not found'; end if;
    delete from sf_listeners where played_at<now()-interval '30 days';
    insert into sf_listeners values(actor,payload->>'listenerHash',now()) on conflict(username,listener_hash) do update set played_at=now();
    select count(*) into n from sf_listeners where username=actor and played_at>now()-interval '30 days';
    return jsonb_build_object('monthlyListeners',n);
  elsif action = 'invite' then
    delete from sf_credentials where username=actor and kind='invite';
    ts=now()+interval '7 days';
    insert into sf_credentials values(payload->>'hash',actor,'invite',ts);
    return jsonb_build_object('username',actor,'expiresAt',extract(epoch from ts)*1000);
  elsif action = 'revoke' then
    delete from sf_credentials where username=actor; return 'true';
  elsif action = 'profile' then
    update sf_creators set data=p || jsonb_build_object('overrides',coalesce(p->'overrides','{}') || payload,'updatedAt',now()) where username=actor;
  elsif action = 'playlists' then
    if payload->>'remove' is distinct from 'true' and exists (
      select 1 from jsonb_array_elements_text(payload->'trackIds') id where not exists (
        select 1 from jsonb_array_elements(p->'tracks') t where t->>'id'=id and t->'publication'->>'status'='published' and (t->>'likeCount')::numeric>=9000
      )) then raise exception 'Playlist contains unavailable songs'; end if;
    select coalesce(jsonb_agg(case when value->>'id'=payload->>'id' then payload else value end),'[]') into result
      from jsonb_array_elements(coalesce(p->'creatorPlaylists','[]')) where payload->>'remove' is distinct from 'true' or value->>'id'<>payload->>'id';
    if payload->>'remove' is distinct from 'true' and not exists(select 1 from jsonb_array_elements(result) v where v->>'id'=payload->>'id') then result=result || jsonb_build_array(payload); end if;
    update sf_creators set data=p || jsonb_build_object('creatorPlaylists',result,'updatedAt',now()) where username=actor;
  elsif action = 'track' then
    if not exists(select 1 from jsonb_array_elements(p->'tracks') t where t->>'id'=payload->>'trackId') then raise exception 'Track not found'; end if;
    if payload->>'status'='published' and not exists(select 1 from jsonb_array_elements(p->'tracks') t where t->>'id'=payload->>'trackId' and (t->>'likeCount')::numeric>=9000 and t->'publication'->>'status'<>'deleted') then raise exception 'Song needs 9000 likes and must not be removed'; end if;
    select jsonb_agg(case when value->>'id'=payload->>'trackId' then value || jsonb_build_object('publication',coalesce(value->'publication','{}') || jsonb_build_object('status',payload->>'status','reviewedAt',now(),'reviewedBy',actor)) else value end) into result from jsonb_array_elements(p->'tracks');
    update sf_creators set data=p || jsonb_build_object('tracks',result,'updatedAt',now()) where username=actor;
  elsif action = 'delete-start' then
    update sf_creators set deleting=true where username=actor;
    delete from sf_credentials where username=actor and kind='invite';
    return p;
  elsif action = 'delete-finish' then
    insert into sf_deleted_creators values(encode(sha256(convert_to(actor,'UTF8')),'hex')) on conflict do nothing;
    delete from sf_creators where username=actor;
    delete from sf_reports where username=actor;
    return 'true';
  else raise exception 'Unknown operation';
  end if;
  select data || jsonb_build_object('monthlyListeners',(select count(*) from sf_listeners where username=actor and played_at>now()-interval '30 days')) into result from sf_creators where username=actor;
  return result;
end;
$$;
