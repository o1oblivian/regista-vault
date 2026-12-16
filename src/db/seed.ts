import type { SQLiteDatabase } from 'expo-sqlite';

import { dbAll, dbFirst, dbRun } from './query';
import { deleteAssetForever } from './repositories/assets';
import { enforceSampleDismissal, upgradeSampleItems } from './repositories/sampleItems';

const SEED_FLAG = 'sample_collection_v1';
/** Set once the automatic showcase has been taken out. */
const SHOWCASE_CLEARED = 'showcase_cleared_v1';

/**
 * Deletes every sample item (ids starting `seed-`), with its documents, service history and files. This covers the
 * sample items the owner loads from the empty home screen and the older built-in showcase (Rolex, Birkin, Leica,
 * LG, Breville, Honda). Items the owner added are left as they are. Returns how many were removed.
 */
export async function removeSampleItems(db: SQLiteDatabase): Promise<number> {
  const rows = await dbAll<{ id: string }>(db, "SELECT id FROM assets WHERE id LIKE 'seed-%'");
  for (const row of rows) await deleteAssetForever(db, row.id);
  return rows.length;
}

/** A library starts empty. An older install that already received the showcase loses those rows once. */
export async function seedIfNeeded(db: SQLiteDatabase): Promise<void> {
  await enforceSampleDismissal(db);
  const cleared = await dbFirst<{ value: string }>(db, 'SELECT value FROM app_meta WHERE key = ?', [SHOWCASE_CLEARED]);
  if (!cleared) {
    await removeSampleItems(db);
    await dbRun(db, 'INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)', [SHOWCASE_CLEARED, '1']);
  }
  await dbRun(db, 'INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)', [SEED_FLAG, '1']);
  await upgradeSampleItems(db);
}
