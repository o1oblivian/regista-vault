-- Invite codes were attached to the oldest workspace this account owns. An owner who also has an older
-- empty ledger would share a code for that one, and the partner or technician would join the empty ledger.
-- The app now passes the workspace it is syncing. When that id is omitted, the oldest owned workspace is
-- still used so an already installed app can share a code. Redeeming is unchanged: it joins whatever
-- workspace the code was created for.

drop function if exists public.create_household_invite(text, text);

create function public.create_household_invite(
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
  if p_code !~ '^[0-9]{6}$' then
    raise exception 'Invite codes are 6 digits.' using errcode = 'P0001';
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

grant execute on function public.create_household_invite(text, text, uuid) to authenticated;

notify pgrst, 'reload schema';
