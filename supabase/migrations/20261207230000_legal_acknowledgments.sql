begin;

-- Receipt of a user's acknowledgment, not a signature or proof of age/rights.
-- No backfill: deployment must not invent acceptance by existing accounts.
create table public.cl_legal_acceptances (
  user_id uuid not null references auth.users(id) on delete cascade,
  terms_version text not null check (terms_version in ('2026-11-30', '2026-12-07')),
  source text not null check (source in ('account', 'mobile-onboarding')),
  recorded_at timestamptz not null default now(),
  primary key (user_id, terms_version, source)
);
alter table public.cl_legal_acceptances enable row level security;
revoke all on public.cl_legal_acceptances from public, anon, authenticated;
grant select on public.cl_legal_acceptances to authenticated;
grant all on public.cl_legal_acceptances to service_role;
create policy own_legal_acceptances on public.cl_legal_acceptances for select to authenticated using (user_id = auth.uid());

create function public.cl_record_account_terms() returns trigger
language plpgsql security definer set search_path=public,pg_temp as $$
declare version text := new.raw_user_meta_data->>'terms_version';
begin
  if version in ('2026-11-30', '2026-12-07') then
    if tg_op = 'UPDATE' then
      if old.raw_user_meta_data->>'terms_version' is not distinct from version then return new; end if;
    end if;
    insert into cl_legal_acceptances(user_id,terms_version,source)
      values(new.id,version,'account') on conflict do nothing;
  end if;
  return new;
end $$;
revoke all on function public.cl_record_account_terms() from public,anon,authenticated;
create trigger cl_account_terms_recorded after insert or update of raw_user_meta_data on auth.users
  for each row execute function public.cl_record_account_terms();

create function public.cl_record_onboarding_terms() returns trigger
language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if new.terms_version in ('2026-11-30', '2026-12-07') then
    if tg_op = 'UPDATE' then
      if old.terms_version is not distinct from new.terms_version then return new; end if;
    end if;
    insert into cl_legal_acceptances(user_id,terms_version,source)
      values(new.user_id,new.terms_version,'mobile-onboarding') on conflict do nothing;
  end if;
  return new;
end $$;
revoke all on function public.cl_record_onboarding_terms() from public,anon,authenticated;
create trigger cl_onboarding_terms_recorded after insert or update of terms_version on public.cl_onboarding
  for each row execute function public.cl_record_onboarding_terms();

-- Preserve all catalogue/first-playlist fixes in the installed function. Support
-- existing app builds without falsely upgrading their accepted terms version.
do $$
declare definition text := pg_get_functiondef('public.cl_complete_onboarding(jsonb)'::regprocedure);
begin
  if position('details->>''termsVersion''<>''2026-11-30''' in definition) = 0
    or position(',false),''2026-11-30'',artist_names' in definition) = 0 then
    raise exception 'Unexpected onboarding function; review legal migration before applying';
  end if;
  definition := replace(definition, 'details->>''termsVersion''<>''2026-11-30''',
    'not coalesce((details->>''termsVersion'') in (''2026-11-30'', ''2026-12-07''), false)');
  definition := replace(definition, ',false),''2026-11-30'',artist_names',
    ',false),details->>''termsVersion'',artist_names');
  execute definition;
end $$;

commit;
