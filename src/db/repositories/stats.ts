import type { SQLiteDatabase } from 'expo-sqlite';

import { vaultItemSql } from '@/domain/vault/vaultPrivacy';
import { getMediaStorageBytes } from '@/lib/mediaStorage';

import { assetVisible, documentVisible } from '../accountScope';
import { dbFirst } from '../query';

export interface LibraryCounts {
  assets: number;
  /** Items and documents waiting in the bin. */
  binned: number;
  documents: number;
  pendingServices: number;
  /** Bytes of photos, receipts and documents stored on this device. */
  storageBytes: number;
}

/** Recomputed only when the underlying tables change, so the directory scan stays off the render path. */
export async function getLibraryCounts(db: SQLiteDatabase, vaultLocked = false): Promise<LibraryCounts> {
  // A document with no item is not in the Vault, and its joined columns read as blank.
  const shown = (alias: string) => (vaultLocked ? `NOT ${vaultItemSql(alias)}` : '1');
  const row = await dbFirst<{ assets: number; binned: number; documents: number; pending: number }>(
    db,
    `SELECT
       (SELECT COUNT(*) FROM assets a WHERE a.deleted_at IS NULL AND ${assetVisible('a')} AND ${shown('a')}) AS assets,
       (SELECT COUNT(*) FROM assets a WHERE a.deleted_at IS NOT NULL AND ${assetVisible('a')} AND ${shown('a')})
         + (SELECT COUNT(*) FROM documents d LEFT JOIN assets a ON a.id = d.asset_id
              WHERE d.deleted_at IS NOT NULL AND ${documentVisible()} AND ${shown('a')}) AS binned,
       (SELECT COUNT(*) FROM documents d LEFT JOIN assets a ON a.id = d.asset_id
          WHERE d.deleted_at IS NULL AND (d.asset_id IS NULL OR a.deleted_at IS NULL) AND ${documentVisible()} AND ${shown('a')}) AS documents,
       (SELECT COUNT(*) FROM maintenance_records m JOIN assets a ON a.id = m.asset_id
          WHERE m.completed_date IS NULL AND a.deleted_at IS NULL AND ${assetVisible('a')} AND ${shown('a')}) AS pending`
  );
  return {
    assets: row?.assets ?? 0,
    binned: row?.binned ?? 0,
    documents: row?.documents ?? 0,
    pendingServices: row?.pending ?? 0,
    storageBytes: getMediaStorageBytes(),
  };
}
