-- A marketplace listing and the sale that follows it.
-- Times are epoch milliseconds, so pull does not have to convert them.
-- A phone that does not send these columns leaves the stored values alone.

alter table public.assets add column if not exists listed_at bigint;
alter table public.assets add column if not exists listed_platform text not null default '';
alter table public.assets add column if not exists listed_price_cents int;
alter table public.assets add column if not exists listing_status text not null default '';
alter table public.assets add column if not exists listing_check_at bigint;
alter table public.assets add column if not exists sold_at bigint;
alter table public.assets add column if not exists sold_price_cents int;
alter table public.assets add column if not exists sold_platform text not null default '';

alter table public.assets drop constraint if exists assets_listing_status_check;
alter table public.assets add constraint assets_listing_status_check
  check (listing_status in ('', 'listed', 'sold'));
alter table public.assets drop constraint if exists assets_listed_platform_check;
alter table public.assets add constraint assets_listed_platform_check
  check (listed_platform in ('', 'facebook', 'ebay', 'gumtree'));
alter table public.assets drop constraint if exists assets_sold_platform_check;
alter table public.assets add constraint assets_sold_platform_check
  check (sold_platform in ('', 'facebook', 'ebay', 'gumtree'));
alter table public.assets drop constraint if exists assets_listed_price_check;
alter table public.assets add constraint assets_listed_price_check
  check (listed_price_cents is null or listed_price_cents >= 0);
alter table public.assets drop constraint if exists assets_sold_price_check;
alter table public.assets add constraint assets_sold_price_check
  check (sold_price_cents is null or sold_price_cents >= 0);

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
    created_at, updated_at, deleted_at,
    listed_at, listed_platform, listed_price_cents, listing_status, listing_check_at,
    sold_at, sold_price_cents, sold_platform)
  select r.id, ws, r.name, coalesce(r.second_name, ''), coalesce(r.brand, ''), coalesce(r.model_number, ''), r.category, r.serial_number,
    coalesce(r.purchase_price_cents, 0), coalesce(r.currency, 'AUD'), r.purchase_date, r.warranty_end_date,
    r.warranty_provider, coalesce(r.location, ''), coalesce(r.status, 'unverified'), coalesce(r.specs_json, '{}'),
    r.maintenance_interval_days, r.next_service_date, r.service_notes, r.store, r.item_type, r.tax_class,
    coalesce(r.work_use_pct, 100), r.gst_cents,
    coalesce(public.ms_to_ts(r.created_at), now()), coalesce(public.ms_to_ts(r.updated_at), now()),
    public.ms_to_ts(r.deleted_at),
    r.listed_at, coalesce(r.listed_platform, ''), r.listed_price_cents, coalesce(r.listing_status, ''), r.listing_check_at,
    r.sold_at, r.sold_price_cents, coalesce(r.sold_platform, '')
  from jsonb_to_recordset(a_rows) as r(
    id text, name text, second_name text, brand text, model_number text, category text, serial_number text,
    purchase_price_cents int, currency text, purchase_date date, warranty_end_date date, warranty_provider text,
    location text, status text, specs_json text, maintenance_interval_days int, next_service_date date,
    service_notes text, store text, item_type text, tax_class text, work_use_pct int, gst_cents int,
    created_at bigint, updated_at bigint, deleted_at bigint,
    listed_at bigint, listed_platform text, listed_price_cents int, listing_status text, listing_check_at bigint,
    sold_at bigint, sold_price_cents int, sold_platform text)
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
    updated_at = excluded.updated_at, deleted_at = excluded.deleted_at,
    listed_at = case when exists (select 1 from jsonb_array_elements(a_rows) elem where elem->>'id' = t.id and elem ? 'listed_at') then excluded.listed_at else t.listed_at end,
    listed_platform = case when exists (select 1 from jsonb_array_elements(a_rows) elem where elem->>'id' = t.id and elem ? 'listed_platform') then excluded.listed_platform else t.listed_platform end,
    listed_price_cents = case when exists (select 1 from jsonb_array_elements(a_rows) elem where elem->>'id' = t.id and elem ? 'listed_price_cents') then excluded.listed_price_cents else t.listed_price_cents end,
    listing_status = case when exists (select 1 from jsonb_array_elements(a_rows) elem where elem->>'id' = t.id and elem ? 'listing_status') then excluded.listing_status else t.listing_status end,
    listing_check_at = case when exists (select 1 from jsonb_array_elements(a_rows) elem where elem->>'id' = t.id and elem ? 'listing_check_at') then excluded.listing_check_at else t.listing_check_at end,
    sold_at = case when exists (select 1 from jsonb_array_elements(a_rows) elem where elem->>'id' = t.id and elem ? 'sold_at') then excluded.sold_at else t.sold_at end,
    sold_price_cents = case when exists (select 1 from jsonb_array_elements(a_rows) elem where elem->>'id' = t.id and elem ? 'sold_price_cents') then excluded.sold_price_cents else t.sold_price_cents end,
    sold_platform = case when exists (select 1 from jsonb_array_elements(a_rows) elem where elem->>'id' = t.id and elem ? 'sold_platform') then excluded.sold_platform else t.sold_platform end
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
