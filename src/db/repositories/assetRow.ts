import type { SQLiteDatabase } from 'expo-sqlite';

import { deriveAssetStatus } from '@/lib/assetStatus';
import { toCents } from '@/lib/money';
import type { NewAssetInput } from '@/types/asset';

import { dbRun } from '../query';

// The row insert lives apart from `assets.ts`, which also stores photos and files, so it can be used (and tested)
// without the file system.

/** The store as stored: trimmed, and null when blank so "no store" is one state, not two. */
export function cleanStore(store: string | undefined): string | null {
  const trimmed = store?.trim();
  return trimmed ? trimmed : null;
}

export function serializeSpecs(specs: Record<string, string>): string {
  const cleaned = Object.entries(specs)
    .map(([key, value]) => [key.trim(), value.trim()] as const)
    .filter(([key, value]) => key !== '' && value !== '');
  return JSON.stringify(Object.fromEntries(cleaned));
}

/**
 * Inserts the asset row. `photoUri` and `receiptUri` must already be in their final form
 * (permanent `file://` copies, or a remote photo URL). Call inside a transaction.
 */
export async function insertAssetRow(
  db: SQLiteDatabase,
  id: string,
  input: NewAssetInput,
  photoUri: string,
  receiptUri: string | undefined
): Promise<void> {
  const now = Date.now();
  await dbRun(
    db,
    `INSERT INTO assets (
       id, name, second_name, brand, model_number, category, parent_asset_id, serial_number, purchase_price_cents,
       currency, purchase_date, warranty_end_date, warranty_provider, photo_uri, receipt_uri, location,
       status, specs_json, maintenance_interval_days, next_service_date, service_notes,
       created_at, updated_at, store, item_type, filed_as, work_use_pct, gst_cents,
       extended_warranty, extended_warranty_note, price_tax, replacement_value_cents, acv_cents,
       tax_claimable, tax_region
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      input.name.trim(),
      input.secondName?.trim() ?? '',
      input.brand.trim(),
      input.modelNumber.trim(),
      input.category,
      input.parentAssetId?.trim() || null,
      input.serialNumber ?? null,
      toCents(input.purchasePrice),
      input.currency,
      input.purchaseDate,
      input.warrantyEndDate,
      input.warrantyProvider ?? null,
      photoUri,
      receiptUri ?? null,
      input.location.trim(),
      deriveAssetStatus({
        serialNumber: input.serialNumber,
        receiptUrl: receiptUri,
        warrantyCardUrl: input.warrantyCardUrl,
      }),
      serializeSpecs(input.specs),
      input.maintenanceIntervalDays ?? null,
      null,
      input.serviceNotes ?? null,
      now,
      now,
      cleanStore(input.store),
      input.itemType ?? null,
      input.recordClass ?? null,
      input.workUsePct ?? 100,
      input.gstPaid === undefined ? null : toCents(input.gstPaid),
      input.extendedWarranty ? 1 : 0,
      input.extendedWarranty ? (input.extendedWarrantyNote?.trim() || null) : null,
      input.priceTax ?? null,
      input.replacementValue === undefined ? null : toCents(input.replacementValue),
      input.actualCashValue === undefined ? null : toCents(input.actualCashValue),
      input.taxClaimable ? 1 : 0,
      input.taxRegion ?? null,
    ]
  );
}
