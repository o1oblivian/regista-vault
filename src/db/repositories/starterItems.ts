import type { SQLiteDatabase } from 'expo-sqlite';

import { assetVisible } from '../accountScope';
import { dbFirst } from '../query';

/**
 * Items in the vault that use up the free allowance. Counted: live rows this phone is showing right now.
 * Not counted: sample items (`seed-` / `demo-`), anything in the Bin, another account's rows while they are
 * hidden, and tombstones in `deleted_records`. There is no stored lifetime counter, so an empty vault is zero
 * even when this phone used to hold items.
 */
export async function countStarterItems(db: SQLiteDatabase): Promise<number> {
  const row = await dbFirst<{ n: number | string }>(
    db,
    `SELECT COUNT(*) AS n FROM assets
     WHERE deleted_at IS NULL
       AND id NOT LIKE 'seed-%' AND id NOT LIKE 'demo-%'
       AND ${assetVisible()}`
  );
  const count = Number(row?.n ?? 0);
  return Number.isFinite(count) && count > 0 ? Math.floor(count) : 0;
}
