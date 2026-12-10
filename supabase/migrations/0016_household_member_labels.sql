-- "This device" is a label the phone adds for the account that is signed in. It is not a device name, so it is
-- not stored. Household members can also read each other's account email, which the screen uses when a member
-- has no display name.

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
  device text := left(btrim(coalesce(p_device_name, '')), 80);
  label text := left(btrim(coalesce(p_display_name, '')), 80);
begin
  if uid is null then
    raise exception 'Sign in, then enter the code.' using errcode = 'P0001';
  end if;
  if lower(device) = 'this device' then
    device := '';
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

update public.workspace_members
set device_name = null
where lower(btrim(device_name)) = 'this device';

create or replace function public.list_household_members(p_workspace_id uuid)
returns table (
  user_id uuid,
  role text,
  device_name text,
  display_name text,
  email text,
  joined_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not public.is_workspace_member(p_workspace_id) then
    raise exception 'You are not in this household.' using errcode = 'P0001';
  end if;

  return query
  select m.user_id, m.role, m.device_name, m.display_name, u.email::text, m.joined_at
  from public.workspace_members m
  join auth.users u on u.id = m.user_id
  where m.workspace_id = p_workspace_id
  order by m.joined_at asc;
end $$;

revoke all on function public.list_household_members(uuid) from public;
grant execute on function public.list_household_members(uuid) to authenticated;

notify pgrst, 'reload schema';
