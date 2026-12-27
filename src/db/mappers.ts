import { CALIBRATION_TITLE, INSPECTION_TITLE, WORK_SPEC, workEvery } from '@/domain/assets/workRecord';
import { normalizeTime } from '@/domain/reminders/reminderSchedule';
import { isTaxRegionCode } from '@/domain/tax/taxRegions';
import { isVaultItem } from '@/domain/vault/vaultPrivacy';
import { convertAmount } from '@/lib/exchange';
import { fromCents, getActiveCurrency } from '@/lib/money';
import type {
  Asset,
  BinnedAsset,
  BinnedDocument,
  ListingPlatform,
  ListingStatus,
  MaintenanceItem,
  MaintenanceRecord,
  VaultDocument,
} from '@/types/asset';

import type { AssetRow, DocumentRow, MaintenanceItemRow, MaintenanceRow } from './rows';

function orUndefined<T>(value: T | null | undefined): T | undefined {
  return value === null || value === undefined ? undefined : value;
}

function listingPlatform(value: string | null | undefined): ListingPlatform | undefined {
  if (value === 'facebook' || value === 'ebay' || value === 'gumtree') return value;
  return undefined;
}

function listingStatus(value: string | null | undefined): ListingStatus | undefined {
  if (value === 'listed' || value === 'sold') return value;
  return undefined;
}

/** Specs are free-form text pairs; anything that is not a string value is dropped. */
export function parseSpecs(json: string): Record<string, string> {
  try {
    const parsed: unknown = JSON.parse(json);
    if (typeof parsed !== 'object' || parsed === null) return {};
    return Object.fromEntries(
      Object.entries(parsed).filter((entry): entry is [string, string] => typeof entry[1] === 'string')
    );
  } catch {
    return {};
  }
}

/** The mark a document or service carries when the item it belongs to is in the Vault. */
function vaultMark(row: { asset_category?: string | null; asset_filed_as?: string | null }): { isVaultItem?: true } {
  return isVaultItem({ category: row.asset_category, recordClass: row.asset_filed_as }) ? { isVaultItem: true } : {};
}

export function rowToAsset(row: AssetRow): Asset {
  const home = getActiveCurrency();
  const paid = fromCents(row.purchase_price_cents);
  const listedOn = listingPlatform(row.listed_platform);
  const holding = listingStatus(row.listing_status);
  const soldOn = listingPlatform(row.sold_platform);
  return {
    id: row.id,
    name: row.name,
    ...(row.second_name?.trim() ? { secondName: row.second_name.trim() } : {}),
    brand: row.brand,
    modelNumber: row.model_number,
    category: row.category,
    ...(row.parent_asset_id?.trim() ? { parentAssetId: row.parent_asset_id.trim() } : {}),
    itemType: row.item_type ?? undefined,
    recordClass: row.filed_as ?? undefined,
    workUsePct: row.work_use_pct ?? 100,
    gstPaid: row.gst_cents === null || row.gst_cents === undefined ? undefined : fromCents(row.gst_cents),
    ...(row.price_tax === 'included' || row.price_tax === 'extra' || row.price_tax === 'hidden'
      ? { priceTax: row.price_tax }
      : {}),
    ...(row.tax_claimable === 1 ? { taxClaimable: true as const } : {}),
    ...(isTaxRegionCode(row.tax_region ?? undefined) ? { taxRegion: row.tax_region as string } : {}),
    serialNumber: orUndefined(row.serial_number),
    purchasePrice: convertAmount(paid, row.currency, home),
    currency: home,
    originalPrice: paid,
    originalCurrency: row.currency,
    ...(row.replacement_value_cents == null ? {} : { replacementValue: fromCents(row.replacement_value_cents) }),
    ...(row.acv_cents == null ? {} : { actualCashValue: fromCents(row.acv_cents) }),
    purchaseDate: row.purchase_date,
    warrantyEndDate: row.warranty_end_date,
    warrantyProvider: orUndefined(row.warranty_provider),
    ...(row.extended_warranty === 1
      ? { extendedWarranty: true as const, extendedWarrantyNote: orUndefined(row.extended_warranty_note ?? null) }
      : {}),
    store: orUndefined(row.store),
    photoUrl: row.photo_uri,
    receiptUrl: orUndefined(row.receipt_uri),
    location: row.location,
    status: row.status,
    specs: parseSpecs(row.specs_json),
    maintenanceIntervalDays: orUndefined(row.maintenance_interval_days),
    nextServiceDate: orUndefined(row.next_service_date),
    nextServiceTime: normalizeTime(row.next_service_time) ?? undefined,
    serviceNotes: orUndefined(row.service_notes),
    ...(row.listed_at == null ? {} : { listedAt: row.listed_at }),
    ...(listedOn ? { listedPlatform: listedOn } : {}),
    ...(row.listed_price_cents == null ? {} : { listedPrice: fromCents(row.listed_price_cents) }),
    ...(holding ? { listingStatus: holding } : {}),
    ...(row.listing_check_at == null ? {} : { listingCheckAt: row.listing_check_at }),
    ...(row.sold_at == null ? {} : { soldAt: row.sold_at }),
    ...(row.sold_price_cents == null ? {} : { soldPrice: fromCents(row.sold_price_cents) }),
    ...(soldOn ? { soldPlatform: soldOn } : {}),
  };
}

/** A row from the bin. `deleted_at` is always set there, so a missing value is treated as "just now". */
export function rowToBinnedAsset(row: AssetRow): BinnedAsset {
  return { ...rowToAsset(row), deletedAt: row.deleted_at ?? row.updated_at };
}

/** ISO dates compare correctly as strings, so overdue needs no date parsing. */
export function rowToMaintenance(row: MaintenanceRow, todayIso: string): MaintenanceRecord {
  const isPending = row.completed_date === null;
  return {
    id: row.id,
    assetId: row.asset_id,
    title: row.title,
    dueDate: row.due_date,
    dueTime: normalizeTime(row.due_time) ?? undefined,
    completedDate: orUndefined(row.completed_date),
    isOverdue: isPending && row.due_date < todayIso,
    cost: row.cost_cents === null ? undefined : fromCents(row.cost_cents),
    notes: orUndefined(row.notes),
    provider: orUndefined(row.provider),
    receiptUrl: orUndefined(row.receipt_uri),
    intervalDays: row.interval_days != null && row.interval_days > 0 ? row.interval_days : undefined,
  };
}

/** The gap this task repeats on: its own, then a calibration or inspection interval, then the item's service interval. */
function taskInterval(row: MaintenanceItemRow, own: number | undefined): number | undefined {
  if (own !== undefined) return own;
  const specs = parseSpecs(row.asset_specs_json ?? '');
  const named =
    row.title === CALIBRATION_TITLE
      ? workEvery(specs, WORK_SPEC.calibrationEvery)
      : row.title === INSPECTION_TITLE
        ? workEvery(specs, WORK_SPEC.inspectionEvery)
        : null;
  const asset = row.asset_interval_days != null && row.asset_interval_days > 0 ? row.asset_interval_days : undefined;
  if (row.title === CALIBRATION_TITLE || row.title === INSPECTION_TITLE) return named ?? asset;
  return asset;
}

export function rowToMaintenanceItem(row: MaintenanceItemRow, todayIso: string): MaintenanceItem {
  const record = rowToMaintenance(row, todayIso);
  return {
    ...record,
    assetName: row.asset_name,
    assetPhotoUrl: row.asset_photo_uri,
    assetLocation: row.asset_location,
    assetRecordClass: row.asset_filed_as ?? '',
    ...vaultMark(row),
    intervalDays: taskInterval(row, record.intervalDays),
  };
}

export function rowToBinnedDocument(row: DocumentRow): BinnedDocument {
  return { ...rowToDocument(row), deletedAt: row.deleted_at ?? row.created_at };
}

export function rowToDocument(row: DocumentRow): VaultDocument {
  return {
    id: row.id,
    ...vaultMark(row),
    assetId: orUndefined(row.asset_id),
    assetName: orUndefined(row.asset_name),
    kind: row.kind,
    title: row.title,
    fileUri: row.file_uri,
    mimeType: orUndefined(row.mime_type),
    sizeBytes: orUndefined(row.size_bytes),
    createdAt: row.created_at,
  };
}
