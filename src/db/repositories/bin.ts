import type { SQLiteDatabase } from 'expo-sqlite';

import type { BinnedAsset } from '@/types/asset';

import { assetVisible } from '../accountScope';
import { rowToBinnedAsset } from '../mappers';
import { dbAll, dbRun } from '../query';
import type { AssetRow } from '../rows';
import { assertVaultEditable, assertVaultOpen } from './vaultAccess';

/** How long an item stays in the bin before it is deleted for good. */
export const BIN_RETENTION_DAYS = 30;

export const DAY_MS = 24 * 60 * 60 * 1000;

/** Days left before an item is cleared out of the bin, never below zero. */
export function binDaysLeft(deletedAt: number, now: number = Date.now()): number {
  const expiresAt = deletedAt + BIN_RETENTION_DAYS * DAY_MS;
  return Math.max(0, Math.ceil((expiresAt - now) / DAY_MS));
}

/**
 * Moves an item to the bin. Its documents, maintenance history and files stay exactly where they are, so a
 * restore brings back the whole item. Does nothing when the item is missing or already binned.
 */
export async function moveToBin(db: SQLiteDatabase, id: string, now: number = Date.now()): Promise<void> {
  await assertVaultEditable(db, 'asset', id);
  await dbRun(db, 'UPDATE assets SET deleted_at = ? WHERE id = ? AND deleted_at IS NULL', [now, id]);
}

/** Brings an item back from the bin. Does nothing when it is not in the bin. */
export async function restoreFromBin(db: SQLiteDatabase, id: string): Promise<void> {
  await assertVaultOpen(db, 'asset', id);
  await dbRun(db, 'UPDATE assets SET deleted_at = NULL WHERE id = ? AND deleted_at IS NOT NULL', [id]);
}

/** Binned items, most recently deleted first. */
export async function listBinnedAssets(db: SQLiteDatabase): Promise<BinnedAsset[]> {
  const rows = await dbAll<AssetRow>(
    db,
    `SELECT * FROM assets WHERE deleted_at IS NOT NULL AND ${assetVisible()} ORDER BY deleted_at DESC`
  );
  return rows.map(rowToBinnedAsset);
}

/** Ids in the bin, optionally only those deleted before `deletedBefore` (epoch milliseconds). */
export async function listBinnedIds(db: SQLiteDatabase, deletedBefore?: number): Promise<string[]> {
  const rows =
    deletedBefore === undefined
      ? await dbAll<{ id: string }>(db, `SELECT id FROM assets WHERE deleted_at IS NOT NULL AND ${assetVisible()}`)
      : await dbAll<{ id: string }>(
          db,
          `SELECT id FROM assets WHERE deleted_at IS NOT NULL AND deleted_at < ? AND ${assetVisible()}`,
          [deletedBefore]
        );
  return rows.map((row) => row.id);
}
