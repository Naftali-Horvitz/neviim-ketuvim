-- =====================================================================
-- Emulates the parts of a Supabase database that our migrations rely on,
-- for plain PostgreSQL: PGlite in tests and the Docker database.
--
-- NEVER run this on a real Supabase project — these objects already exist
-- there. `npm run db:setup` does not run files from this directory.
-- =====================================================================

-- API roles used by Supabase's Data API and by RLS policies.
create role anon nologin;
create role authenticated nologin;
grant usage on schema public to anon, authenticated;
-- Supabase grants table privileges to the API roles by default; RLS restricts them.
alter default privileges in schema public grant all on tables to anon, authenticated;

-- Minimal Supabase Auth: users table and auth.uid() (reads the JWT claims of the request).
create schema auth;
create table auth.users (
  id                 uuid primary key,
  email              text,
  raw_user_meta_data jsonb not null default '{}'
);
-- Sign-in sessions; signing out deletes the session (the API checks it: sessionCheck.ts).
create table auth.sessions (
  id      uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade
);
create function auth.uid() returns uuid
  language sql stable
as $$
  select nullif(
    coalesce(
      current_setting('request.jwt.claim.sub', true),
      nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'
    ),
    ''
  )::uuid
$$;
grant usage on schema auth to anon, authenticated;
