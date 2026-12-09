-- Optional second name for an item. Empty means none was entered.
-- Pull already sends every column (`to_jsonb`), so a phone on this version receives it.
-- Push has to name the column. A phone that does not send `second_name` leaves the stored value alone.

alter table public.assets add column if not exists second_name text not null default '';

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

  insert into public.assets as t (
    id, workspace_id, name, second_name, brand, model_number, category, serial_number, purchase_price_cents, currency,
    purchase_date, warranty_end_date, warranty_provider, location, status, specs_json, maintenance_interval_days,
    next_service_date, service_notes, store, item_type, tax_class, work_use_pct, gst_cents,
    created_at, updated_at, deleted_at)
  select r.id, ws, r.name, coalesce(r.second_name, ''), coalesce(r.brand, ''), coalesce(r.model_number, ''), r.category, r.serial_number,
    coalesce(r.purchase_price_cents, 0), coalesce(r.currency, 'AUD'), r.purchase_date, r.warranty_end_date,
    r.warranty_provider, coalesce(r.location, ''), coalesce(r.status, 'unverified'), coalesce(r.specs_json, '{}'),
    r.maintenance_interval_days, r.next_service_date, r.service_notes, r.store, r.item_type, r.tax_class,
    coalesce(r.work_use_pct, 100), r.gst_cents,
    coalesce(public.ms_to_ts(r.created_at), now()), coalesce(public.ms_to_ts(r.updated_at), now()),
    public.ms_to_ts(r.deleted_at)
  from jsonb_to_recordset(a_rows) as r(
    id text, name text, second_name text, brand text, model_number text, category text, serial_number text,
    purchase_price_cents int, currency text, purchase_date date, warranty_end_date date, warranty_provider text,
    location text, status text, specs_json text, maintenance_interval_days int, next_service_date date,
    service_notes text, store text, item_type text, tax_class text, work_use_pct int, gst_cents int,
    created_at bigint, updated_at bigint, deleted_at bigint)
  on conflict (id) do update set
    name = excluded.name,
    second_name = case
      when exists (
        select 1 from jsonb_array_elements(a_rows) as elem
        where elem->>'id' = t.id and elem ? 'second_name'
      ) then excluded.second_name
      else t.second_name
    end,
    brand = excluded.brand, model_number = excluded.model_number, category = excluded.category,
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
