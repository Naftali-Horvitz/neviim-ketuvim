-- =====================================================================
-- User profiles (design: docs/design/generic-learning-tracker.md, phase G3).
--
-- One row per Supabase Auth user, created automatically on sign-up.
-- display_name starts from the Google account name and can be changed by the user.
-- Nothing here is used for authorization (user metadata is user-editable).
-- =====================================================================

create table public.profiles (
  id           uuid        primary key references auth.users (id) on delete cascade,
  display_name text        not null,
  created_at   timestamptz not null default now(),

  constraint profiles_display_name_length check (length(btrim(display_name)) between 1 and 80)
);

comment on table public.profiles is 'One profile per user; created by a trigger on auth.users.';

-- Display name for a new user: Google full name, else name, else the e-mail's local part.
create function public.profile_display_name(meta jsonb, email text)
  returns text
  language sql
  immutable
  set search_path = ''
as $$
  select left(btrim(coalesce(
    nullif(btrim(meta ->> 'full_name'), ''),
    nullif(btrim(meta ->> 'name'), ''),
    nullif(btrim(split_part(email, '@', 1)), ''),
    'משתמש'
  )), 80)
$$;

-- Runs as the auth service when a user signs up; it has no rights on public tables,
-- so the function is SECURITY DEFINER. It only inserts the new user's own profile.
create function public.handle_new_user()
  returns trigger
  language plpgsql
  security definer
  set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, public.profile_display_name(new.raw_user_meta_data, new.email))
  on conflict (id) do nothing;
  return new;
end;
$$;

-- Not callable directly by anyone (triggers do not need EXECUTE).
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.profile_display_name(jsonb, text) from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Users who signed up before this migration.
insert into public.profiles (id, display_name)
select u.id, public.profile_display_name(u.raw_user_meta_data, u.email)
from auth.users u
on conflict (id) do nothing;

-- ---------------------------------------------------------------------
-- Row Level Security: each user reads and renames only their own profile.
-- ---------------------------------------------------------------------
alter table public.profiles enable row level security;

create policy "Users read their own profile"
  on public.profiles for select
  to authenticated
  using (id = (select auth.uid()));

create policy "Users update their own profile"
  on public.profiles for update
  to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (display_name) on public.profiles to authenticated;
