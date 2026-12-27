import type { AssetCategory, AssetStatus, DocumentKind, RecordClass } from '@/types/asset';

/** Row types mirroring the v2 schema (plain JSON only). Mapped to domain types in `mappers.ts`. */

export interface AssetRow {
  id: string;
  name: string;
  /** Another name for the same product. Empty when none was entered. */
  second_name?: string | null;
  brand: string;
  model_number: string;
  category: AssetCategory;
  /** The main item this accessory belongs to; null when standalone. */
  parent_asset_id?: string | null;
  item_type?: string | null;
  filed_as?: RecordClass | null;
  work_use_pct?: number;
  gst_cents?: number | null;
  /** `included`, `extra`, `hidden`, or null when the owner has not said. */
  price_tax?: string | null;
  /** 1 when the owner marked the item as one they intend to claim, otherwise 0. */
  tax_claimable?: number | null;
  /** Currency code of the country whose tax applies when the owner overrode the default; null follows the currency. */
  tax_region?: string | null;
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
  /** `HH:mm`. Null means 9:00 AM. */
  next_service_time?: string | null;
  service_notes: string | null;
  created_at: number;
  updated_at: number;
  store: string | null;
  /** Epoch milliseconds when the item was moved to the bin; null while it is live. */
  deleted_at: number | null;
  /** Epoch milliseconds. Null until a listing is shared or opened. */
  listed_at?: number | null;
  listed_platform?: string | null;
  listed_price_cents?: number | null;
  /** `listed`, `sold`, or empty when the item has never been listed. */
  listing_status?: string | null;
  /** Epoch milliseconds for the next sold check-in. */
  listing_check_at?: number | null;
  sold_at?: number | null;
  sold_price_cents?: number | null;
  sold_platform?: string | null;
}

export interface MaintenanceRow {
  id: string;
  asset_id: string;
  title: string;
  due_date: string;
  /** `HH:mm`. Null means 9:00 AM. */
  due_time?: string | null;
  completed_date: string | null;
  cost_cents: number | null;
  notes: string | null;
  created_at: number;
  provider?: string | null;
  receipt_uri?: string | null;
  interval_days?: number | null;
}

export interface MaintenanceItemRow extends MaintenanceRow {
  asset_name: string;
  asset_photo_uri: string;
  asset_location: string;
  asset_filed_as: string | null;
  asset_category?: string | null;
  asset_interval_days: number | null;
  asset_specs_json: string | null;
}

export interface DocumentRow {
  id: string;
  asset_id: string | null;
  asset_name: string | null;
  asset_category?: string | null;
  asset_filed_as?: string | null;
  kind: DocumentKind;
  title: string;
  file_uri: string;
  mime_type: string | null;
  size_bytes: number | null;
  created_at: number;
  /** Set while the document is in the bin. */
  deleted_at?: number | null;
}
