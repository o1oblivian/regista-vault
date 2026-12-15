import type { SQLiteDatabase } from 'expo-sqlite';

import { dbFirst } from '../query';

/**
 * Items saved on this phone that use up the free allowance: every live item, whoever it belongs to, and never the
 * sample items (`seed-` / `demo-`). It counts the phone, not the signed-in account, so signing out or signing in
 * with another address does not start a second allowance. Binned items are not counted: they are on their way out.
 */
export async function countStarterItems(db: SQLiteDatabase): Promise<number> {
  const row = await dbFirst<{ n: number }>(
    db,
    `SELECT COUNT(*) AS n FROM assets
     WHERE deleted_at IS NULL AND id NOT LIKE 'seed-%' AND id NOT LIKE 'demo-%'`
  );
  return row?.n ?? 0;
}
