-- Longer household invite codes, a redeem rate limit, and no client access to the internal pull helper.
--
-- New codes are 12 digits. Codes already issued as 6 digits still redeem until they expire, so a share
-- that is already in someone's messages keeps working. A signed-in account may try 10 codes an hour.
-- `_pull_table` stays callable from `pull_workspace_changes` only: that function is SECURITY DEFINER so
-- sync still works after EXECUTE is revoked from authenticated.
--
-- Run this on the Supabase project. Until it is run, the app cannot store a 12-digit invite.

do $$
declare
  constraint_name text;
begin
  for constraint_name in
    select con.conname
    from pg_constraint con
    where con.conrelid = 'public.household_invites'::regclass
      and con.contype = 'c'
      and pg_get_constraintdef(con.oid) ilike '%code%'
  loop
    execute format('alter table public.household_invites drop constraint %I', constraint_name);
  end loop;
end $$;

alter table public.household_invites
  add constraint household_invites_code_check
  check (code ~ '^[0-9]{6}$' or code ~ '^[0-9]{12}$');

create table if not exists public.invite_redeem_attempts (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  attempted_at timestamptz not null default now()
);
create index if not exists invite_redeem_attempts_user_idx
  on public.invite_redeem_attempts (user_id, attempted_at desc);

alter table public.invite_redeem_attempts enable row level security;
revoke all on public.invite_redeem_attempts from anon, authenticated;

create or replace function public.create_household_invite(
  p_code text,
  p_role text,
  p_workspace_id uuid default null
)
returns table (
  code text,
  workspace_id uuid,
  workspace_name text,
  max_linked int,
  seats_used int
)
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  uid uuid := auth.uid();
  ws uuid;
  ws_name text;
  seats int;
  taken int;
  existing text;
begin
  if uid is null then
    raise exception 'Sign in before sharing an invite.' using errcode = 'P0001';
  end if;
  if p_role not in ('partner', 'technician') then
    raise exception 'Unknown invite role.' using errcode = 'P0001';
  end if;
  if p_code !~ '^[0-9]{12}$' then
    raise exception 'Invite codes are 12 digits.' using errcode = 'P0001';
  end if;

  if p_workspace_id is not null then
    select w.id, w.name, w.max_seats
      into ws, ws_name, seats
    from public.workspaces w
    join public.workspace_members m on m.workspace_id = w.id
    where w.id = p_workspace_id and m.user_id = uid and m.role = 'owner';
    if ws is null then
      raise exception 'Share the code from the household you own.' using errcode = 'P0001';
    end if;
  else
    select w.id, w.name, w.max_seats
      into ws, ws_name, seats
    from public.workspaces w
    join public.workspace_members m on m.workspace_id = w.id
    where m.user_id = uid and m.role = 'owner'
    order by w.created_at asc
    limit 1;
  end if;

  if ws is null then
    raise exception 'Open Regista while signed in once so your household exists, then share the code.' using errcode = 'P0001';
  end if;

  select count(*) into taken from public.workspace_members m where m.workspace_id = ws;
  if taken >= seats then
    raise exception 'This household is full (% of %).', taken, seats using errcode = 'P0001';
  end if;

  select i.code into existing
  from public.household_invites i
  where i.workspace_id = ws and i.role = p_role and i.expires_at > now()
  order by i.created_at desc
  limit 1;

  if existing is null then
    insert into public.household_invites (code, workspace_id, owner_user_id, role, max_linked)
    values (p_code, ws, uid, p_role, seats)
    on conflict (code) do nothing;

    if not exists (
      select 1 from public.household_invites i where i.code = p_code and i.workspace_id = ws
    ) then
      raise exception 'That code is already in use. Share again to make a new one.' using errcode = 'P0001';
    end if;
    existing := p_code;
  else
    update public.household_invites set max_linked = seats where household_invites.code = existing;
  end if;

  return query select existing, ws, ws_name, seats, taken;
end $$;

create or replace function public.redeem_household_invite(
  p_code text,
  p_device_name text,
  p_display_name text
)
returns table (
  code text,
  workspace_id uuid,
  workspace_name text,
  role text,
  max_linked int,
  seats_used int,
  already_member boolean
)
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  uid uuid := auth.uid();
  invite public.household_invites%rowtype;
  ws_name text;
  seats int;
  taken int;
  recent int;
  entered text := regexp_replace(coalesce(p_code, ''), '\D', '', 'g');
  device text := left(btrim(coalesce(p_device_name, '')), 80);
  label text := left(btrim(coalesce(p_display_name, '')), 80);
begin
  if uid is null then
    raise exception 'Sign in, then enter the code.' using errcode = 'P0001';
  end if;
  if lower(device) = 'this device' then
    device := '';
  end if;

  delete from public.invite_redeem_attempts
  where attempted_at < now() - interval '2 days';

  -- Count only a real 6- or 12-digit guess. The app probes redeem with a short code to see whether the
  -- function exists, and that probe must not spend the hourly allowance.
  if entered ~ '^[0-9]{6}$' or entered ~ '^[0-9]{12}$' then
    select count(*) into recent
    from public.invite_redeem_attempts a
    where a.user_id = uid and a.attempted_at > now() - interval '1 hour';
    if recent >= 10 then
      raise exception 'Too many invite attempts just now. Please try again in an hour.' using errcode = 'P0001';
    end if;
    insert into public.invite_redeem_attempts (user_id) values (uid);
  end if;

  select * into invite
  from public.household_invites i
  where i.code = entered and i.expires_at > now();

  if not found then
    raise exception 'That invite code is not valid.' using errcode = 'P0001';
  end if;

  select w.name, w.max_seats into ws_name, seats
  from public.workspaces w
  where w.id = invite.workspace_id;

  select count(*) into taken from public.workspace_members m where m.workspace_id = invite.workspace_id;

  if exists (
    select 1 from public.workspace_members m
    where m.workspace_id = invite.workspace_id and m.user_id = uid
  ) then
    return query select invite.code, invite.workspace_id, ws_name, invite.role, seats, taken, true;
    return;
  end if;

  if taken >= seats then
    raise exception 'This household is full (% of %).', taken, seats using errcode = 'P0001';
  end if;

  begin
    insert into public.workspace_members (workspace_id, user_id, role, device_name, display_name)
    values (invite.workspace_id, uid, invite.role, nullif(device, ''), nullif(label, ''));
  exception
    when sqlstate 'P0001' then
      raise exception 'This household is full (% of %).', taken, seats using errcode = 'P0001';
  end;

  taken := taken + 1;
  return query select invite.code, invite.workspace_id, ws_name, invite.role, seats, taken, false;
end $$;

-- pull_workspace_changes calls _pull_table. Both used to run as the signed-in user, so authenticated
-- needed EXECUTE on the helper. DEFINER lets the pull RPC keep calling it after that grant is removed.
alter function public.pull_workspace_changes(uuid, bigint) security definer;
alter function public.pull_workspace_changes(uuid, bigint) set search_path = public;

revoke all on function public._pull_table(text, uuid, timestamptz) from public, anon, authenticated;

revoke all on function public.create_household_invite(text, text, uuid) from public;
grant execute on function public.create_household_invite(text, text, uuid) to authenticated;
revoke all on function public.redeem_household_invite(text, text, text) from public;
grant execute on function public.redeem_household_invite(text, text, text) to authenticated;

notify pgrst, 'reload schema';
