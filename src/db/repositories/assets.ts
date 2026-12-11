import type { SQLiteDatabase } from 'expo-sqlite';

import { deriveAssetStatus } from '@/lib/asset-status';
import { createId } from '@/lib/ids';
import { deleteMedia, downloadPhotoOrKeepUrl, persistMedia } from '@/lib/media-storage';
import { toCents } from '@/lib/money';
import type { Asset, NewAssetInput, RecordClass } from '@/types/asset';

import { assetVisible } from '../accountScope';
import { rowToAsset } from '../mappers';
import { dbAll, dbFirst, dbRun, dbTransaction } from '../query';
import type { AssetRow, DocumentRow } from '../rows';
import { insertDocumentRow } from './documents';
import { applyScheduledService } from './maintenance';
import { rememberFromItem } from './productMemory';
import { refreshAssetStatus } from './proof';

/** Editing never touches the receipt; use `replaceReceipt` so the vault stays in step. */
export type UpdateAssetInput = Omit<NewAssetInput, 'receiptUrl' | 'warrantyCardUrl'>;

export async function listAssets(db: SQLiteDatabase): Promise<Asset[]> {
  const rows = await dbAll<AssetRow>(
    db,
    `SELECT * FROM assets WHERE deleted_at IS NULL AND ${assetVisible()} ORDER BY created_at DESC`
  );
  return rows.map(rowToAsset);
}

/** A live item. Anything in the bin reads as missing here: open it from the bin only by restoring it. */
export async function getAsset(db: SQLiteDatabase, id: string): Promise<Asset | null> {
  const row = await dbFirst<AssetRow>(
    db,
    `SELECT * FROM assets WHERE id = ? AND deleted_at IS NULL AND ${assetVisible()}`,
    [id]
  );
  return row ? rowToAsset(row) : null;
}

/** The store as stored: trimmed, and null when blank so "no store" is one state, not two. */
function cleanStore(store: string | undefined): string | null {
  const trimmed = store?.trim();
  return trimmed ? trimmed : null;
}

function serializeSpecs(specs: Record<string, string>): string {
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
       id, name, second_name, brand, model_number, category, serial_number, purchase_price_cents, currency,
       purchase_date, warranty_end_date, warranty_provider, photo_uri, receipt_uri, location,
       status, specs_json, maintenance_interval_days, next_service_date, service_notes,
       created_at, updated_at, store, item_type, filed_as, work_use_pct, gst_cents,
       extended_warranty, extended_warranty_note, price_tax, replacement_value_cents, acv_cents,
       tax_claimable, tax_region
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      input.name.trim(),
      input.secondName?.trim() ?? '',
      input.brand.trim(),
      input.modelNumber.trim(),
      input.category,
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

/** A photo from the camera or library is copied in, one chosen online is downloaded, and none stays none. */
async function storePhoto(source: string): Promise<string> {
  if (source === '') return '';
  return /^https?:\/\//i.test(source) ? downloadPhotoOrKeepUrl(source) : persistMedia(source, 'photos');
}

/**
 * Creates an asset. `photoUrl` and `receiptUrl` are temporary camera or picker
 * files: they are copied into permanent storage first, and removed again if the
 * database write fails so no orphaned files are left behind.
 */
export async function createAsset(db: SQLiteDatabase, input: NewAssetInput): Promise<string> {
  return createAssetWithStoredPhoto(db, input, await storePhoto(input.photoUrl));
}

/**
 * Shared create path once the photo is already in its final form. Copies the receipt and warranty
 * card into permanent storage, writes the asset, its Vault documents and its first service in one
 * transaction, and removes every stored file again if anything fails.
 */
export async function createAssetWithStoredPhoto(
  db: SQLiteDatabase,
  input: NewAssetInput,
  photoUri: string,
  serviceTitle?: string
): Promise<string> {
  const id = createId('asset');
  let receiptUri: string | undefined;
  let warrantyCardUri: string | undefined;

  try {
    if (input.receiptUrl) receiptUri = await persistMedia(input.receiptUrl, 'receipts');
    if (input.warrantyCardUrl) warrantyCardUri = await persistMedia(input.warrantyCardUrl, 'documents');
    const storedReceiptUri = receiptUri;
    const storedWarrantyCardUri = warrantyCardUri;

    await dbTransaction(db, async () => {
      await insertAssetRow(db, id, input, photoUri, storedReceiptUri);
      if (storedReceiptUri) {
        await insertDocumentRow(db, {
          assetId: id,
          kind: 'receipt',
          title: `${input.name.trim()} receipt`,
          fileUri: storedReceiptUri,
        });
      }
      if (storedWarrantyCardUri) {
        await insertDocumentRow(db, {
          assetId: id,
          kind: 'warranty',
          title: `${input.name.trim()} warranty card`,
          fileUri: storedWarrantyCardUri,
        });
      }
      if (input.nextServiceDate) await applyScheduledService(db, id, input.nextServiceDate, serviceTitle);
      await refreshAssetStatus(db, id);
    });
  } catch (error) {
    deleteMedia(photoUri);
    deleteMedia(receiptUri);
    deleteMedia(warrantyCardUri);
    throw error;
  }
  await learnFrom(db, input);
  return id;
}

/**
 * Teaches the product memory what was just filed, so the next scan of the same pack fills the form from it. Learning
 * is a convenience: a failure here never undoes or delays a save.
 */
async function learnFrom(
  db: SQLiteDatabase,
  item: { name: string; brand: string; modelNumber: string; category: NewAssetInput['category']; specs: Record<string, string> }
): Promise<void> {
  try {
    await rememberFromItem(db, item);
  } catch (error) {
    console.log('[memory] could not remember the product', error instanceof Error ? error.message : String(error));
  }
}

export async function updateAsset(db: SQLiteDatabase, id: string, input: UpdateAssetInput): Promise<void> {
  const existing = await dbFirst<{ photo_uri: string }>(db, 'SELECT photo_uri FROM assets WHERE id = ?', [id]);
  if (!existing) throw new Error('Asset not found.');

  const photoChanged = input.photoUrl !== existing.photo_uri;
  const photoUri = photoChanged ? await persistMedia(input.photoUrl, 'photos') : existing.photo_uri;

  try {
    await dbTransaction(db, async () => {
      await dbRun(
        db,
        `UPDATE assets SET
           name = ?, second_name = ?, brand = ?, model_number = ?, category = ?, serial_number = ?,
           purchase_price_cents = ?, currency = ?, purchase_date = ?, warranty_end_date = ?,
           warranty_provider = ?, photo_uri = ?, location = ?, specs_json = ?,
           maintenance_interval_days = ?, service_notes = ?, updated_at = ?, store = ?, item_type = ?,
           filed_as = ?, work_use_pct = ?, gst_cents = ?,
           extended_warranty = ?, extended_warranty_note = ?, price_tax = ?,
           replacement_value_cents = ?, acv_cents = ?, tax_claimable = ?, tax_region = ?
         WHERE id = ?`,
        [
          input.name.trim(),
          input.secondName?.trim() ?? '',
          input.brand.trim(),
          input.modelNumber.trim(),
          input.category,
          input.serialNumber ?? null,
          toCents(input.purchasePrice),
          input.currency,
          input.purchaseDate,
          input.warrantyEndDate,
          input.warrantyProvider ?? null,
          photoUri,
          input.location.trim(),
          serializeSpecs(input.specs),
          input.maintenanceIntervalDays ?? null,
          input.serviceNotes ?? null,
          Date.now(),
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
          id,
        ]
      );
      await applyScheduledService(db, id, input.nextServiceDate);
      await refreshAssetStatus(db, id);
    });
  } catch (error) {
    if (photoChanged) deleteMedia(photoUri);
    throw error;
  }
  if (photoChanged) deleteMedia(existing.photo_uri);
  await learnFrom(db, input);
}

/** Sets a new primary receipt, replacing (and deleting) the previous one and its vault entry. */
export async function replaceReceipt(
  db: SQLiteDatabase,
  assetId: string,
  sourceUri: string,
  mimeType?: string
): Promise<void> {
  const asset = await dbFirst<{ name: string; receipt_uri: string | null }>(
    db,
    'SELECT name, receipt_uri FROM assets WHERE id = ?',
    [assetId]
  );
  if (!asset) throw new Error('Asset not found.');

  const receiptUri = await persistMedia(sourceUri, 'receipts', mimeType);
  try {
    await dbTransaction(db, async () => {
      if (asset.receipt_uri) await dbRun(db, 'DELETE FROM documents WHERE file_uri = ?', [asset.receipt_uri]);
      await dbRun(db, 'UPDATE assets SET receipt_uri = ? WHERE id = ?', [receiptUri, assetId]);
      await insertDocumentRow(db, {
        assetId,
        kind: 'receipt',
        title: `${asset.name} receipt`,
        fileUri: receiptUri,
        mimeType,
      });
      await refreshAssetStatus(db, assetId);
    });
  } catch (error) {
    deleteMedia(receiptUri);
    throw error;
  }
  deleteMedia(asset.receipt_uri ?? undefined);
}

/**
 * Deletes the asset for good: its maintenance records, its documents and every file they reference. There is
 * no undo. Day to day deletion goes through `moveToBin` instead, and this runs when the bin is emptied or an
 * item has sat in it past the retention period.
 */
export async function deleteAssetForever(db: SQLiteDatabase, id: string): Promise<void> {
  const asset = await dbFirst<{ photo_uri: string; receipt_uri: string | null }>(
    db,
    'SELECT photo_uri, receipt_uri FROM assets WHERE id = ?',
    [id]
  );
  if (!asset) return;

  const documents = await dbAll<Pick<DocumentRow, 'file_uri'>>(
    db,
    'SELECT file_uri FROM documents WHERE asset_id = ?',
    [id]
  );

  await dbTransaction(db, async () => {
    await dbRun(db, 'DELETE FROM documents WHERE asset_id = ?', [id]);
    await dbRun(db, 'DELETE FROM maintenance_records WHERE asset_id = ?', [id]);
    await dbRun(db, 'DELETE FROM assets WHERE id = ?', [id]);
  });

  const files = new Set([asset.photo_uri, asset.receipt_uri, ...documents.map((doc) => doc.file_uri)]);
  files.forEach((uri) => deleteMedia(uri ?? undefined));
}

/**
 * Moves an item to another file (Work, Personal, School / Kids, Collectible) without opening the whole form.
 * An item always sits in one file. Business use resets to 100 when the item leaves Work, unless the owner has
 * marked it as claimable, in which case the share they recorded is kept.
 */
export async function setItemFiling(db: SQLiteDatabase, id: string, filedAs: RecordClass): Promise<void> {
  await dbRun(
    db,
    `UPDATE assets SET filed_as = ?,
       work_use_pct = CASE WHEN ? = 'work' OR tax_claimable = 1 THEN work_use_pct ELSE 100 END, updated_at = ? WHERE id = ?`,
    [filedAs, filedAs, Date.now(), id]
  );
}
