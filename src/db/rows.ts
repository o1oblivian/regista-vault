import type { AssetCategory, AssetStatus, DocumentKind, RecordClass } from '@/types/asset';

/** Row types mirroring the v2 schema (plain JSON only). Mapped to domain types in `mappers.ts`. */

export interface AssetRow {
  id: string;
  name: string;
  brand: string;
  model_number: string;
  category: AssetCategory;
  item_type?: string | null;
  filed_as?: RecordClass | null;
  work_use_pct?: number;
  gst_cents?: number | null;
  /** `included`, `extra`, `hidden`, or null when the owner has not said. */
  price_tax?: string | null;
  serial_number: string | null;
  purchase_price_cents: number;
  currency: string;
  replacement_value_cents?: number | null;
  acv_cents?: number | null;
  purchase_date: string;
  warranty_end_date: string;
  warranty_provider: string | null;
  extended_warranty?: number | null;
  extended_warranty_note?: string | null;
  photo_uri: string;
  receipt_uri: string | null;
  location: string;
  status: AssetStatus;
  specs_json: string;
  maintenance_interval_days: number | null;
  next_service_date: string | null;
  service_notes: string | null;
  created_at: number;
  updated_at: number;
  store: string | null;
  /** Epoch milliseconds when the item was moved to the bin; null while it is live. */
  deleted_at: number | null;
}

export interface MaintenanceRow {
  id: string;
  asset_id: string;
  title: string;
  due_date: string;
  completed_date: string | null;
  cost_cents: number | null;
  notes: string | null;
  created_at: number;
}

export interface MaintenanceItemRow extends MaintenanceRow {
  asset_name: string;
  asset_photo_uri: string;
}

export interface DocumentRow {
  id: string;
  asset_id: string | null;
  asset_name: string | null;
  kind: DocumentKind;
  title: string;
  file_uri: string;
  mime_type: string | null;
  size_bytes: number | null;
  created_at: number;
  /** Set while the document is in the bin. */
  deleted_at?: number | null;
}
