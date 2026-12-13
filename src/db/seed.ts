import type { SQLiteDatabase } from 'expo-sqlite';

import { dbAll, dbFirst, dbRun } from './query';
import { deleteAssetForever } from './repositories/assets';

const SEED_FLAG = 'sample_collection_v1';
/** Set once the automatic showcase has been taken out. */
const SHOWCASE_CLEARED = 'showcase_cleared_v1';

/**
 * Deletes the showcase items (Rolex, Birkin, Leica, LG, Breville, Honda) and their documents and service
 * history. Only rows whose ids start with `seed-`. Items the owner added are left as they are.
 */
export async function removeShowcaseCollection(db: SQLiteDatabase): Promise<number> {
  const rows = await dbAll<{ id: string }>(db, "SELECT id FROM assets WHERE id LIKE 'seed-%'");
  for (const row of rows) await deleteAssetForever(db, row.id);
  return rows.length;
}

/** A library starts empty. An older install that already received the showcase loses those rows once. */
export async function seedIfNeeded(db: SQLiteDatabase): Promise<void> {
  const cleared = await dbFirst<{ value: string }>(db, 'SELECT value FROM app_meta WHERE key = ?', [SHOWCASE_CLEARED]);
  if (!cleared) {
    await removeShowcaseCollection(db);
    await dbRun(db, 'INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)', [SHOWCASE_CLEARED, '1']);
  }
  await dbRun(db, 'INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)', [SEED_FLAG, '1']);
}
