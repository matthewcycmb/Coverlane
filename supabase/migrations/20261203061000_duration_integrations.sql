-- Keep onboarding, listening-history validation and analysis jobs on the same
-- server-owned policy as the public catalog. No listener data is deleted.
do $$
declare definition text; rule record;
begin
  for rule in select * from (values
    ('public.cl_record_listens(jsonb)', '(t->>''likeCount'')::numeric>=1000', 'cl_engagement_eligible(c.username,t) and cl_duration_eligible(t)'),
    ('public.cl_enqueue_music()', '(t->>''likeCount'')::numeric>=1000', 'cl_engagement_eligible(new.username,t) and cl_duration_eligible(t)'),
    ('public.cl_claim_music(integer)', '(t->>''likeCount'')::numeric>=1000', 'cl_engagement_eligible(c.username,t) and cl_duration_eligible(t)'),
    ('public.cl_claim_music(integer)', '(t->>''likeCount'')::numeric desc', 'cl_popularity(c.username,t) desc'),
    ('public.cl_prepare_first_playlist(jsonb)', 'coalesce((t->>''likeCount'')::bigint,0)>=1000', 'cl_engagement_eligible(c.username,t) and cl_duration_eligible(t)'),
    ('public.cl_complete_onboarding(jsonb)', 'coalesce((t.value->>''likeCount'')::bigint,0)>=1000', 'cl_engagement_eligible(c.username,t.value) and cl_duration_eligible(t.value)'),
    ('public.cl_complete_onboarding(jsonb)', 'coalesce((t.value->>''likeCount'')::bigint,0) desc', 'cl_popularity(c.username,t.value) desc')
  ) as rules(signature,old_sql,new_sql) loop
    definition=pg_get_functiondef(rule.signature::regprocedure);
    if strpos(definition,rule.old_sql)=0 then raise exception 'Review policy integration: %',rule.signature; end if;
    execute replace(definition,rule.old_sql,rule.new_sql);
  end loop;
end $$;

-- Derived analysis of excluded audio must not occupy worker slots or remain a
-- recommendation input. Original recordings and saved listener playlists stay intact.
delete from public.cl_music_profiles m where not exists (
  select 1 from public.sf_creators c cross join lateral jsonb_array_elements(c.data->'tracks') t
  where c.username=m.username and t->>'id'=m.track_id and not c.deleting
    and not coalesce((c.data->>'reviewOnly')::boolean,false)
    and t->'publication'->>'status'='published' and coalesce(t->>'audio','')<>''
    and cl_duration_eligible(t) and cl_engagement_eligible(c.username,t)
);
insert into public.cl_music_profiles(username,track_id,audio_path)
select c.username,t->>'id',t->>'audio' from public.sf_creators c
cross join lateral jsonb_array_elements(c.data->'tracks') t
where not c.deleting and not coalesce((c.data->>'reviewOnly')::boolean,false)
  and t->'publication'->>'status'='published' and coalesce(t->>'audio','')<>''
  and cl_duration_eligible(t) and cl_engagement_eligible(c.username,t)
on conflict do nothing;
