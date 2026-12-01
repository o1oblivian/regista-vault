-- Regista multi-tenant workspaces, row level security, sync RPCs and the vault-documents bucket.
--
-- Mirrors the on-device SQLite schema at version 14 (`src/db/migrations/v14.ts`). Run once in the Supabase SQL
-- Editor, or with `supabase db push`. Safe to read top to bottom; each section says what it is for.
--
-- Differences from the device, all on purpose:
--  * Record ids (`assets`, `documents`, `maintenance_logs`) are TEXT, not UUID: the app makes ids such as
--    `asset_lq3x9k2a` on the phone, so a UUID column would reject every row. Workspaces and members use UUIDs.
--  * The device table `maintenance_records` is called `maintenance_logs` here; the sync functions translate.
--  * The phone stores times as epoch milliseconds; here they are timestamptz. The sync functions convert both ways.
--  * File paths on the phone (`photo_uri`, `receipt_uri`, `file_uri`) mean nothing on a server and are not stored.
--    A document's file lives in the `vault-documents` bucket and `documents.storage_path` points at it.
--  * `server_created_at` / `server_modified_at` are set by the server and drive "what changed since I last pulled",
--    so a phone with a wrong clock cannot hide changes from other devices.
--  * `purged` marks a permanent delete (as opposed to an item sitting in the bin, which is `deleted_at` only).

-- ============================================================================================================
-- 1. Helpers
-- ============================================================================================================

create or replace function public.ms_to_ts(ms bigint) returns timestamptz
language sql immutable as $$ select case when ms is null then null else to_timestamp(ms / 1000.0) end $$;

create or replace function public.ts_to_ms(ts timestamptz) returns bigint
language sql immutable as $$ select case when ts is null then null else floor(extract(epoch from ts) * 1000)::bigint end $$;

-- Stamps the server-side clocks. clock_timestamp() (not now()) so two writes in one transaction still order.
create or replace function public.stamp_server_columns() returns trigger
language plpgsql as $$
begin
  new.server_modified_at := clock_timestamp();
  if tg_op = 'INSERT' then
    new.server_created_at := clock_timestamp();
  else
    new.server_created_at := old.server_created_at;
  end if;
  return new;
end $$;

create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ============================================================================================================
-- 2. Workspaces and members
-- ============================================================================================================

create table if not exists public.workspaces (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  type        text not null check (type in ('residential', 'industrial')),
  plan_tier   text not null check (plan_tier in ('solo', 'duo', 'fleet')),
  max_seats   int  not null default 1 check (max_seats >= 1),
  -- Deleting the owner's account deletes the workspace and everything in it (privacy erasure).
  owner_id    uuid references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists public.workspace_members (
  id            uuid primary key default gen_random_uuid(),
  workspace_id  uuid not null references public.workspaces (id) on delete cascade,
  user_id       uuid not null references auth.users (id) on delete cascade,
  role          text not null check (role in ('owner', 'partner', 'technician')),
  device_name   text,
  joined_at     timestamptz not null default now(),
  unique (workspace_id, user_id)
);
create index if not exists idx_workspace_members_user on public.workspace_members (user_id);

create trigger trg_workspaces_touch before update on public.workspaces
  for each row execute function public.touch_updated_at();

-- True when the signed-in user belongs to the workspace. SECURITY DEFINER so the policies on
-- workspace_members itself can use it without recursing into their own policy.
create or replace function public.is_workspace_member(ws uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.workspace_members m
    where m.workspace_id = ws and m.user_id = (select auth.uid())
  )
$$;

create or replace function public.is_workspace_owner(ws uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.workspace_members m
    where m.workspace_id = ws and m.user_id = (select auth.uid()) and m.role = 'owner'
  )
$$;

-- The person who creates a workspace becomes its owner member.
create or replace function public.add_workspace_owner() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.owner_id is not null then
    insert into public.workspace_members (workspace_id, user_id, role, device_name)
    values (new.id, new.owner_id, 'owner', null)
    on conflict (workspace_id, user_id) do nothing;
  end if;
  return new;
end $$;
create trigger trg_workspaces_owner after insert on public.workspaces
  for each row execute function public.add_workspace_owner();

-- A workspace can never have more members than its plan allows.
create or replace function public.enforce_seat_limit() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  seats int;
  taken int;
begin
  select w.max_seats into seats from public.workspaces w where w.id = new.workspace_id;
  select count(*) into taken from public.workspace_members m where m.workspace_id = new.workspace_id;
  if taken >= seats then
    raise exception 'This workspace has no free seats (% of %).', taken, seats using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger trg_members_seats before insert on public.workspace_members
  for each row execute function public.enforce_seat_limit();

-- ============================================================================================================
-- 3. Records
-- ============================================================================================================

create table if not exists public.assets (
  id                        text primary key,
  workspace_id              uuid not null references public.workspaces (id) on delete cascade,
  name                      text not null,
  brand                     text not null default '',
  model_number              text not null default '',
  category                  text not null check (category in (
    'footwear', 'bags', 'watches', 'jewellery', 'tech', 'cameras', 'audio', 'machinery', 'appliances', 'mobility',
    'fitness', 'gaming', 'outdoor', 'instruments', 'eyewear', 'furniture',
    'it', 'plant', 'trades', 'vehicles', 'fitout', 'hospitality', 'retail', 'studio', 'warehouse', 'security',
    'facility', 'clinical', 'telecom', 'testing')),
  serial_number             text,
  purchase_price_cents      int  not null default 0 check (purchase_price_cents >= 0),
  currency                  text not null default 'AUD',
  purchase_date             date not null,
  warranty_end_date         date not null,
  warranty_provider         text,
  location                  text not null default '',
  status                    text not null default 'unverified' check (status in ('verified', 'partial', 'unverified')),
  specs_json                text not null default '{}',
  maintenance_interval_days int check (maintenance_interval_days is null or maintenance_interval_days > 0),
  next_service_date         date,
  service_notes             text,
  store                     text,
  item_type                 text,
  tax_class                 text check (tax_class in ('work', 'personal', 'collectible')),
  work_use_pct              int  not null default 100 check (work_use_pct between 1 and 100),
  gst_cents                 int  check (gst_cents is null or gst_cents >= 0),
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now(),
  deleted_at                timestamptz,
  purged                    boolean not null default false,
  server_created_at         timestamptz not null default clock_timestamp(),
  server_modified_at        timestamptz not null default clock_timestamp()
);
create index if not exists idx_assets_workspace on public.assets (workspace_id, server_modified_at);

create table if not exists public.documents (
  id                 text primary key,
  workspace_id       uuid not null references public.workspaces (id) on delete cascade,
  asset_id           text references public.assets (id) on delete cascade,
  kind               text not null default 'other' check (kind in ('receipt', 'warranty', 'manual', 'insurance', 'other')),
  title              text not null,
  mime_type          text,
  size_bytes         bigint check (size_bytes is null or size_bytes >= 0),
  -- Object path inside the vault-documents bucket. Must start with this row's workspace id.
  storage_path       text,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  deleted_at         timestamptz,
  purged             boolean not null default false,
  server_created_at  timestamptz not null default clock_timestamp(),
  server_modified_at timestamptz not null default clock_timestamp(),
  constraint documents_storage_path_in_workspace
    check (storage_path is null or storage_path like workspace_id::text || '/%')
);
create index if not exists idx_documents_workspace on public.documents (workspace_id, server_modified_at);
create index if not exists idx_documents_asset on public.documents (asset_id);

create table if not exists public.maintenance_logs (
  id                 text primary key,
  workspace_id       uuid not null references public.workspaces (id) on delete cascade,
  asset_id           text not null references public.assets (id) on delete cascade,
  title              text not null,
  due_date           date not null,
  completed_date     date,
  cost_cents         int check (cost_cents is null or cost_cents >= 0),
  notes              text,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  deleted_at         timestamptz,
  purged             boolean not null default false,
  server_created_at  timestamptz not null default clock_timestamp(),
  server_modified_at timestamptz not null default clock_timestamp()
);
create index if not exists idx_maintenance_workspace on public.maintenance_logs (workspace_id, server_modified_at);
create index if not exists idx_maintenance_asset on public.maintenance_logs (asset_id);

create trigger trg_assets_stamp before insert or update on public.assets
  for each row execute function public.stamp_server_columns();
create trigger trg_documents_stamp before insert or update on public.documents
  for each row execute function public.stamp_server_columns();
create trigger trg_maintenance_stamp before insert or update on public.maintenance_logs
  for each row execute function public.stamp_server_columns();

-- ============================================================================================================
-- 4. Row level security
-- ============================================================================================================

alter table public.workspaces        enable row level security;
alter table public.workspace_members enable row level security;
alter table public.assets            enable row level security;
alter table public.documents         enable row level security;
alter table public.maintenance_logs  enable row level security;

-- Workspaces: members read; anyone signed in can create one they own; only the owner changes or removes it.
create policy "workspaces: members read" on public.workspaces for select to authenticated
  using (owner_id = (select auth.uid()) or public.is_workspace_member(id));
create policy "workspaces: create as owner" on public.workspaces for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy "workspaces: owner updates" on public.workspaces for update to authenticated
  using (public.is_workspace_owner(id)) with check (public.is_workspace_owner(id));
create policy "workspaces: owner deletes" on public.workspaces for delete to authenticated
  using (public.is_workspace_owner(id));

-- Members: members see each other; the owner adds, changes and removes; anyone can leave.
create policy "members: read own workspace" on public.workspace_members for select to authenticated
  using (public.is_workspace_member(workspace_id));
create policy "members: owner adds" on public.workspace_members for insert to authenticated
  with check (public.is_workspace_owner(workspace_id));
create policy "members: owner updates" on public.workspace_members for update to authenticated
  using (public.is_workspace_owner(workspace_id)) with check (public.is_workspace_owner(workspace_id));
create policy "members: owner removes or self leaves" on public.workspace_members for delete to authenticated
  using (public.is_workspace_owner(workspace_id) or user_id = (select auth.uid()));

-- Records: a row is reachable only by a member of the row's workspace.
create policy "assets: members select" on public.assets for select to authenticated
  using (public.is_workspace_member(workspace_id));
create policy "assets: members insert" on public.assets for insert to authenticated
  with check (public.is_workspace_member(workspace_id));
create policy "assets: members update" on public.assets for update to authenticated
  using (public.is_workspace_member(workspace_id)) with check (public.is_workspace_member(workspace_id));
create policy "assets: members delete" on public.assets for delete to authenticated
  using (public.is_workspace_member(workspace_id));

create policy "documents: members select" on public.documents for select to authenticated
  using (public.is_workspace_member(workspace_id));
create policy "documents: members insert" on public.documents for insert to authenticated
  with check (public.is_workspace_member(workspace_id));
create policy "documents: members update" on public.documents for update to authenticated
  using (public.is_workspace_member(workspace_id)) with check (public.is_workspace_member(workspace_id));
create policy "documents: members delete" on public.documents for delete to authenticated
  using (public.is_workspace_member(workspace_id));

create policy "maintenance_logs: members select" on public.maintenance_logs for select to authenticated
  using (public.is_workspace_member(workspace_id));
create policy "maintenance_logs: members insert" on public.maintenance_logs for insert to authenticated
  with check (public.is_workspace_member(workspace_id));
create policy "maintenance_logs: members update" on public.maintenance_logs for update to authenticated
  using (public.is_workspace_member(workspace_id)) with check (public.is_workspace_member(workspace_id));
create policy "maintenance_logs: members delete" on public.maintenance_logs for delete to authenticated
  using (public.is_workspace_member(workspace_id));

-- ============================================================================================================
-- 5. Sync RPCs (the pull-then-push contract of WatermelonDB's synchronize())
-- ============================================================================================================

-- One row as the phone expects it: server bookkeeping removed, timestamps back to epoch milliseconds.
create or replace function public._row_for_client(j jsonb) returns jsonb
language sql immutable as $$
  select (j - 'server_created_at' - 'server_modified_at' - 'purged') || jsonb_build_object(
    'created_at', public.ts_to_ms((j ->> 'created_at')::timestamptz),
    'updated_at', public.ts_to_ms((j ->> 'updated_at')::timestamptz),
    'deleted_at', public.ts_to_ms((j ->> 'deleted_at')::timestamptz))
$$;

-- created / updated / deleted for one table since `since`. Internal: only the two RPCs below call it, and it
-- runs as the caller, so row level security applies to every row it reads.
create or replace function public._pull_table(tbl text, ws uuid, since timestamptz) returns jsonb
language plpgsql stable set search_path = public as $$
declare
  result jsonb;
begin
  if tbl not in ('assets', 'documents', 'maintenance_logs') then
    raise exception 'unknown sync table %', tbl;
  end if;
  execute format($sql$
    select jsonb_build_object(
      'created', coalesce(jsonb_agg(public._row_for_client(to_jsonb(t))) filter (where not t.purged and t.server_created_at > $2), '[]'::jsonb),
      'updated', coalesce(jsonb_agg(public._row_for_client(to_jsonb(t))) filter (where not t.purged and t.server_created_at <= $2), '[]'::jsonb),
      'deleted', coalesce(jsonb_agg(t.id) filter (where t.purged and $2 > to_timestamp(0)), '[]'::jsonb))
    from public.%I t
    where t.workspace_id = $1 and t.server_modified_at > $2
  $sql$, tbl) into result using ws, since;
  return result;
end $$;

-- Everything that changed in the workspace after `last_pulled_at` (epoch ms; 0 for a first sync).
-- Returns { changes: { assets, documents, maintenance_logs }, timestamp } with timestamp in epoch ms.
create or replace function public.pull_workspace_changes(workspace_id uuid, last_pulled_at bigint default 0)
returns jsonb
language plpgsql stable set search_path = public as $$
#variable_conflict use_column
declare
  ws    uuid := pull_workspace_changes.workspace_id;
  since timestamptz := public.ms_to_ts(coalesce(pull_workspace_changes.last_pulled_at, 0));
  now_ms bigint := public.ts_to_ms(clock_timestamp());
begin
  if not public.is_workspace_member(ws) then
    raise exception 'You are not a member of this workspace.' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'changes', jsonb_build_object(
      'assets', public._pull_table('assets', ws, since),
      'documents', public._pull_table('documents', ws, since),
      'maintenance_logs', public._pull_table('maintenance_logs', ws, since)),
    'timestamp', now_ms);
end $$;

-- Applies a phone's changes: { assets: { created, updated, deleted }, documents: ..., maintenance_logs: ... } with
-- rows in the phone's shape (epoch ms times, snake_case columns). Last write wins by `updated_at`; a row that
-- belongs to another workspace, or was permanently deleted, is silently left alone, so one workspace can never
-- overwrite another's data by reusing an id. Everything happens in one transaction.
create or replace function public.push_workspace_changes(workspace_id uuid, changes jsonb)
returns void
language plpgsql set search_path = public as $$
#variable_conflict use_column
declare
  ws uuid := push_workspace_changes.workspace_id;
  a_rows jsonb;
  d_rows jsonb;
  m_rows jsonb;
begin
  if not public.is_workspace_member(ws) then
    raise exception 'You are not a member of this workspace.' using errcode = '42501';
  end if;

  a_rows := coalesce(changes -> 'assets' -> 'created', '[]') || coalesce(changes -> 'assets' -> 'updated', '[]');
  d_rows := coalesce(changes -> 'documents' -> 'created', '[]') || coalesce(changes -> 'documents' -> 'updated', '[]');
  m_rows := coalesce(changes -> 'maintenance_logs' -> 'created', '[]') || coalesce(changes -> 'maintenance_logs' -> 'updated', '[]');

  -- Assets first, so documents and service records can point at them.
  insert into public.assets as t (
    id, workspace_id, name, brand, model_number, category, serial_number, purchase_price_cents, currency,
    purchase_date, warranty_end_date, warranty_provider, location, status, specs_json, maintenance_interval_days,
    next_service_date, service_notes, store, item_type, tax_class, work_use_pct, gst_cents,
    created_at, updated_at, deleted_at)
  select r.id, ws, r.name, coalesce(r.brand, ''), coalesce(r.model_number, ''), r.category, r.serial_number,
    coalesce(r.purchase_price_cents, 0), coalesce(r.currency, 'AUD'), r.purchase_date, r.warranty_end_date,
    r.warranty_provider, coalesce(r.location, ''), coalesce(r.status, 'unverified'), coalesce(r.specs_json, '{}'),
    r.maintenance_interval_days, r.next_service_date, r.service_notes, r.store, r.item_type, r.tax_class,
    coalesce(r.work_use_pct, 100), r.gst_cents,
    coalesce(public.ms_to_ts(r.created_at), now()), coalesce(public.ms_to_ts(r.updated_at), now()),
    public.ms_to_ts(r.deleted_at)
  from jsonb_to_recordset(a_rows) as r(
    id text, name text, brand text, model_number text, category text, serial_number text,
    purchase_price_cents int, currency text, purchase_date date, warranty_end_date date, warranty_provider text,
    location text, status text, specs_json text, maintenance_interval_days int, next_service_date date,
    service_notes text, store text, item_type text, tax_class text, work_use_pct int, gst_cents int,
    created_at bigint, updated_at bigint, deleted_at bigint)
  on conflict (id) do update set
    name = excluded.name, brand = excluded.brand, model_number = excluded.model_number, category = excluded.category,
    serial_number = excluded.serial_number, purchase_price_cents = excluded.purchase_price_cents,
    currency = excluded.currency, purchase_date = excluded.purchase_date,
    warranty_end_date = excluded.warranty_end_date, warranty_provider = excluded.warranty_provider,
    location = excluded.location, status = excluded.status, specs_json = excluded.specs_json,
    maintenance_interval_days = excluded.maintenance_interval_days, next_service_date = excluded.next_service_date,
    service_notes = excluded.service_notes, store = excluded.store, item_type = excluded.item_type,
    tax_class = excluded.tax_class, work_use_pct = excluded.work_use_pct, gst_cents = excluded.gst_cents,
    updated_at = excluded.updated_at, deleted_at = excluded.deleted_at
  where t.workspace_id = excluded.workspace_id and not t.purged and excluded.updated_at > t.updated_at;

  insert into public.documents as t (
    id, workspace_id, asset_id, kind, title, mime_type, size_bytes, storage_path, created_at, updated_at, deleted_at)
  select r.id, ws, r.asset_id, coalesce(r.kind, 'other'), r.title, r.mime_type, r.size_bytes, r.storage_path,
    coalesce(public.ms_to_ts(r.created_at), now()), coalesce(public.ms_to_ts(r.updated_at), now()),
    public.ms_to_ts(r.deleted_at)
  from jsonb_to_recordset(d_rows) as r(
    id text, asset_id text, kind text, title text, mime_type text, size_bytes bigint, storage_path text,
    created_at bigint, updated_at bigint, deleted_at bigint)
  on conflict (id) do update set
    asset_id = excluded.asset_id, kind = excluded.kind, title = excluded.title, mime_type = excluded.mime_type,
    size_bytes = excluded.size_bytes, storage_path = coalesce(excluded.storage_path, t.storage_path),
    updated_at = excluded.updated_at, deleted_at = excluded.deleted_at
  where t.workspace_id = excluded.workspace_id and not t.purged and excluded.updated_at > t.updated_at;

  insert into public.maintenance_logs as t (
    id, workspace_id, asset_id, title, due_date, completed_date, cost_cents, notes, created_at, updated_at)
  select r.id, ws, r.asset_id, r.title, r.due_date, r.completed_date, r.cost_cents, r.notes,
    coalesce(public.ms_to_ts(r.created_at), now()), coalesce(public.ms_to_ts(r.updated_at), now())
  from jsonb_to_recordset(m_rows) as r(
    id text, asset_id text, title text, due_date date, completed_date date, cost_cents int, notes text,
    created_at bigint, updated_at bigint)
  on conflict (id) do update set
    asset_id = excluded.asset_id, title = excluded.title, due_date = excluded.due_date,
    completed_date = excluded.completed_date, cost_cents = excluded.cost_cents, notes = excluded.notes,
    updated_at = excluded.updated_at
  where t.workspace_id = excluded.workspace_id and not t.purged and excluded.updated_at > t.updated_at;

  -- Permanent deletes. The row stays as a tombstone so other phones learn about it on their next pull.
  update public.assets t set purged = true, deleted_at = coalesce(t.deleted_at, now()), updated_at = now()
  where t.workspace_id = ws and not t.purged
    and t.id in (select jsonb_array_elements_text(coalesce(changes -> 'assets' -> 'deleted', '[]')));

  update public.documents t set purged = true, deleted_at = coalesce(t.deleted_at, now()), updated_at = now()
  where t.workspace_id = ws and not t.purged and (
    t.id in (select jsonb_array_elements_text(coalesce(changes -> 'documents' -> 'deleted', '[]')))
    or t.asset_id in (select a.id from public.assets a where a.workspace_id = ws and a.purged));

  update public.maintenance_logs t set purged = true, deleted_at = coalesce(t.deleted_at, now()), updated_at = now()
  where t.workspace_id = ws and not t.purged and (
    t.id in (select jsonb_array_elements_text(coalesce(changes -> 'maintenance_logs' -> 'deleted', '[]')))
    or t.asset_id in (select a.id from public.assets a where a.workspace_id = ws and a.purged));
end $$;

-- Only signed-in users may call the sync functions; the helpers are internal.
revoke all on function public.pull_workspace_changes(uuid, bigint) from public, anon;
revoke all on function public.push_workspace_changes(uuid, jsonb) from public, anon;
revoke all on function public._pull_table(text, uuid, timestamptz) from public, anon;
grant execute on function public.pull_workspace_changes(uuid, bigint) to authenticated;
grant execute on function public.push_workspace_changes(uuid, jsonb) to authenticated;
grant execute on function public._pull_table(text, uuid, timestamptz) to authenticated;

-- ============================================================================================================
-- 6. Storage: the vault-documents bucket
-- ============================================================================================================
-- Objects are stored as  <workspace id>/<anything>/<file>.  A person can read or write an object only when they
-- are a member of the workspace named by the first folder of its path.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'vault-documents', 'vault-documents', false, 26214400, -- 25 MB per file
  array['image/jpeg', 'image/png', 'image/heic', 'image/webp', 'application/pdf']
)
on conflict (id) do nothing;

-- The workspace a storage path belongs to, or null when its first folder is not a UUID.
create or replace function public.workspace_of_path(path text) returns uuid
language sql immutable set search_path = public, storage as $$
  select case
    when (storage.foldername(path))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then ((storage.foldername(path))[1])::uuid
  end
$$;

create policy "vault-documents: members read" on storage.objects for select to authenticated
  using (bucket_id = 'vault-documents' and public.is_workspace_member(public.workspace_of_path(name)));
create policy "vault-documents: members upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'vault-documents' and public.is_workspace_member(public.workspace_of_path(name)));
create policy "vault-documents: members replace" on storage.objects for update to authenticated
  using (bucket_id = 'vault-documents' and public.is_workspace_member(public.workspace_of_path(name)))
  with check (bucket_id = 'vault-documents' and public.is_workspace_member(public.workspace_of_path(name)));
create policy "vault-documents: members delete" on storage.objects for delete to authenticated
  using (bucket_id = 'vault-documents' and public.is_workspace_member(public.workspace_of_path(name)));
