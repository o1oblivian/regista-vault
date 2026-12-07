-- Account profiles and the onboarding flag.
--
-- Every account gets one profile row the moment it is created, with onboarding_completed = false. The app keeps a
-- new or returning account on the setup screens (account type, trade and crew, plan) until that flag is true, and
-- sets it only after the plan step is confirmed.
--
-- Run this once in the Supabase SQL Editor, or with `supabase db push`. The app still works before it is run:
-- it falls back to the flag stored on the phone and tries again on the next launch.

create table if not exists public.profiles (
  id                    uuid primary key references auth.users (id) on delete cascade,
  onboarding_completed  boolean not null default false,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

drop trigger if exists trg_profiles_touch on public.profiles;
create trigger trg_profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();

alter table public.profiles enable row level security;

drop policy if exists "profiles: read own" on public.profiles;
create policy "profiles: read own" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()));

-- An account created before this migration may have no row, so the app can create its own.
drop policy if exists "profiles: create own" on public.profiles;
create policy "profiles: create own" on public.profiles
  for insert to authenticated
  with check (id = (select auth.uid()));

drop policy if exists "profiles: update own" on public.profiles;
create policy "profiles: update own" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

grant select, insert, update on public.profiles to authenticated;

-- A new account starts with onboarding_completed = false.
create or replace function public.create_profile_for_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, onboarding_completed)
  values (new.id, false)
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists trg_auth_user_profile on auth.users;
create trigger trg_auth_user_profile after insert on auth.users
  for each row execute function public.create_profile_for_new_user();

-- Backfill. An account that already has records, a household with records, or a cloud backup was in use before
-- this flow existed, so it is marked complete and its access is not interrupted. An account with none of those
-- has never used the app and goes through setup.
insert into public.profiles (id, onboarding_completed)
select
  u.id,
  (
    exists (
      select 1
      from public.workspace_members m
      join public.assets a on a.workspace_id = m.workspace_id
      where m.user_id = u.id
    )
    or exists (
      select 1
      from public.workspace_members m
      join public.documents d on d.workspace_id = m.workspace_id
      where m.user_id = u.id
    )
    or exists (
      select 1
      from storage.objects o
      where o.bucket_id = 'vault-backups'
        and (storage.foldername(o.name))[1] = u.id::text
    )
  )
from auth.users u
on conflict (id) do update
  set onboarding_completed = public.profiles.onboarding_completed or excluded.onboarding_completed;
