-- PostgREST's upsert includes the conflict key in its UPDATE target list.
-- RLS still requires both old and new user_id to equal auth.uid().
grant update(user_id) on public.cl_onboarding to authenticated;
