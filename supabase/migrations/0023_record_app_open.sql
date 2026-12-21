-- Make public.record_app_open available on the live project.
--
-- 0021_app_installs.sql already defines this table and function, but a project that never ran 0021
-- answers the app's RPC with 404. This migration is safe to run whether or not 0021 was applied:
-- the table is created only if missing, the function is replaced in place, and guests stay anonymous.
-- It does not touch storage, including the private vault-backups bucket.
--
-- Guests never create a Supabase user. The app calls this with the anon key, a random install id,
-- the platform, and the app version. No email, name, items, or photos. Clients cannot read the table.

create table if not exists public.app_installs (
  install_id text primary key check (char_length(install_id) between 8 and 64),
  platform text not null check (platform in ('ios', 'android', 'web', 'unknown')),
  app_version text not null default '' check (char_length(app_version) <= 32),
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  open_count integer not null default 1 check (open_count > 0)
);

create index if not exists app_installs_last_seen_idx on public.app_installs (last_seen_at desc);

alter table public.app_installs enable row level security;
revoke all on public.app_installs from anon, authenticated;

create or replace function public.record_app_open(
  p_install_id text,
  p_platform text,
  p_app_version text default ''
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  platform text := lower(trim(coalesce(p_platform, '')));
  version text := left(trim(coalesce(p_app_version, '')), 32);
begin
  if char_length(trim(coalesce(p_install_id, ''))) < 8 or char_length(p_install_id) > 64 then
    raise exception 'invalid install id';
  end if;
  if platform not in ('ios', 'android', 'web', 'unknown') then
    raise exception 'invalid platform';
  end if;

  insert into public.app_installs (install_id, platform, app_version)
  values (trim(p_install_id), platform, version)
  on conflict (install_id) do update
    set last_seen_at = now(),
        open_count = public.app_installs.open_count + 1,
        platform = excluded.platform,
        app_version = excluded.app_version;
end;
$$;

revoke all on function public.record_app_open(text, text, text) from public;
grant execute on function public.record_app_open(text, text, text) to anon, authenticated;

-- PostgREST caches the schema. Without a reload, a newly created function can still 404.
notify pgrst, 'reload schema';
