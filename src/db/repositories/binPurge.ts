import type { SQLiteDatabase } from 'expo-sqlite';

import { deleteAssetForever } from './assets';
import { BIN_RETENTION_DAYS, DAY_MS, listBinnedIds } from './bin';
import { listBinnedDocumentIds } from './documentBin';
import { deleteDocumentForever } from './documents';
import { assertVaultEditable, outsideVaultIds } from './vaultAccess';

/** Permanently deletes one item that is in the bin. A live item is left alone. */
export async function deleteBinnedAssetForever(db: SQLiteDatabase, id: string): Promise<void> {
  await assertVaultEditable(db, 'asset', id);
  const binned = await listBinnedIds(db);
  if (binned.includes(id)) await deleteAssetForever(db, id);
}

/** Permanently deletes one document that is in the bin, with its file. */
export async function deleteBinnedDocumentForever(db: SQLiteDatabase, id: string): Promise<void> {
  await assertVaultEditable(db, 'document', id);
  await deleteDocumentForever(db, id);
}

/**
 * Permanently deletes everything in the bin, items first (their documents go with them). Returns how many went.
 * Luxury items are left in it: they can be restored from the bin, and otherwise go when their 30 days are up.
 */
export async function emptyBin(db: SQLiteDatabase): Promise<number> {
  const assetIds = await outsideVaultIds(db, 'asset', await listBinnedIds(db));
  for (const id of assetIds) await deleteAssetForever(db, id);
  // Read after the items are gone: documents that went with an item no longer exist.
  const documentIds = await outsideVaultIds(db, 'document', await listBinnedDocumentIds(db));
  for (const id of documentIds) await deleteDocumentForever(db, id);
  return assetIds.length + documentIds.length;
}

/** Permanently deletes items and documents that have been in the bin longer than the retention period. */
export async function purgeExpiredBin(db: SQLiteDatabase, now: number = Date.now()): Promise<number> {
  const cutoff = now - BIN_RETENTION_DAYS * DAY_MS;
  const assetIds = await listBinnedIds(db, cutoff);
  for (const id of assetIds) await deleteAssetForever(db, id);
  const documentIds = await listBinnedDocumentIds(db, cutoff);
  for (const id of documentIds) await deleteDocumentForever(db, id);
  return assetIds.length + documentIds.length;
}
