-- Household and crew invite codes.
--
-- A code belongs to the owner's workspace and remembers how many accounts that plan allows. Another signed-in
-- account redeems it and becomes a member, up to that limit (2 for Residential Duo, the workspace's own
-- max_seats otherwise). The code stays valid for 30 days and can be used again until the household is full,
-- so sharing it twice does not use up the only seat.
--
-- Clients cannot insert members or codes themselves. The owner-only member policy would block the person
-- joining, so both steps go through these functions.

alter table public.workspace_members add column if not exists display_name text;

create table if not exists public.household_invites (
  code           text primary key check (code ~ '^[0-9]{6}$'),
  workspace_id   uuid not null references public.workspaces (id) on delete cascade,
  owner_user_id  uuid not null references auth.users (id) on delete cascade,
  role           text not null check (role in ('partner', 'technician')),
  max_linked     int  not null check (max_linked >= 1),
  created_at     timestamptz not null default now(),
  expires_at     timestamptz not null default (now() + interval '30 days')
);
create index if not exists idx_household_invites_workspace on public.household_invites (workspace_id);

alter table public.household_invites enable row level security;

create policy "invites: owner reads" on public.household_invites
  for select to authenticated
  using (public.is_workspace_owner(workspace_id));

grant select on public.household_invites to authenticated;

-- Stores a code for the signed-in owner's workspace, or returns the one already shared, and records the
-- plan's account limit. Fails when every seat is taken.
create or replace function public.create_household_invite(p_code text, p_role text)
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
  if p_code !~ '^[0-9]{6}$' then
    raise exception 'Invite codes are 6 digits.' using errcode = 'P0001';
  end if;

  select w.id, w.name, w.max_seats
    into ws, ws_name, seats
  from public.workspaces w
  join public.workspace_members m on m.workspace_id = w.id
  where m.user_id = uid and m.role = 'owner'
  order by w.created_at asc
  limit 1;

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

-- Adds the signed-in account to the household the code belongs to, when a seat is free.
create or replace function public.redeem_household_invite(
  p_code text,
  p_device_name text,
  p_display_name text
)
returns table (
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
declare
  uid uuid := auth.uid();
  invite public.household_invites%rowtype;
  ws_name text;
  seats int;
  taken int;
  device text := left(btrim(coalesce(p_device_name, '')), 80);
  label text := left(btrim(coalesce(p_display_name, '')), 80);
begin
  if uid is null then
    raise exception 'Sign in, then enter the code.' using errcode = 'P0001';
  end if;

  select * into invite
  from public.household_invites i
  where i.code = p_code and i.expires_at > now();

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
    return query select invite.workspace_id, ws_name, invite.role, seats, taken, true;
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
  return query select invite.workspace_id, ws_name, invite.role, seats, taken, false;
end $$;

revoke all on function public.create_household_invite(text, text) from public;
revoke all on function public.redeem_household_invite(text, text, text) from public;
grant execute on function public.create_household_invite(text, text) to authenticated;
grant execute on function public.redeem_household_invite(text, text, text) to authenticated;
