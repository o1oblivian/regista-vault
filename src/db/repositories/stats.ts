import type { SQLiteDatabase } from 'expo-sqlite';

import { getMediaStorageBytes } from '@/lib/media-storage';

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
export async function getLibraryCounts(db: SQLiteDatabase): Promise<LibraryCounts> {
  const row = await dbFirst<{ assets: number; binned: number; documents: number; pending: number }>(
    db,
    `SELECT
       (SELECT COUNT(*) FROM assets WHERE deleted_at IS NULL) AS assets,
       (SELECT COUNT(*) FROM assets WHERE deleted_at IS NOT NULL)
         + (SELECT COUNT(*) FROM documents WHERE deleted_at IS NOT NULL) AS binned,
       (SELECT COUNT(*) FROM documents d LEFT JOIN assets a ON a.id = d.asset_id
          WHERE d.deleted_at IS NULL AND (d.asset_id IS NULL OR a.deleted_at IS NULL)) AS documents,
       (SELECT COUNT(*) FROM maintenance_records m JOIN assets a ON a.id = m.asset_id
          WHERE m.completed_date IS NULL AND a.deleted_at IS NULL) AS pending`
  );
  return {
    assets: row?.assets ?? 0,
    binned: row?.binned ?? 0,
    documents: row?.documents ?? 0,
    pendingServices: row?.pending ?? 0,
    storageBytes: getMediaStorageBytes(),
  };
}
