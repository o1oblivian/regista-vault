import type { SQLiteDatabase } from 'expo-sqlite';

import { buildSampleItems, SAMPLE_ID_PREFIX } from '@/domain/assets/sampleItems';
import { todayIso } from '@/lib/dates';

import { dbRun, dbTransaction } from '../query';
import { insertAssetRow } from './assetRow';

/**
 * Puts the four sample items on this phone, dated from today and priced in `currency`. Samples loaded before (one
 * removed to the bin, say) are replaced, so loading twice never doubles them. Returns how many were added.
 * Their ids start `seed-`, which is what keeps them out of sync, the free allowance and every export. Their photos
 * are pictures that ship with the app, stored as short addresses (see `lib/samplePhotoUri`), so there is no file to
 * copy in or to clean up: replacing them is a row delete.
 */
export async function loadSampleItems(db: SQLiteDatabase, currency: string, today: string = todayIso()): Promise<number> {
  const items = buildSampleItems(today, currency);
  await dbTransaction(db, async () => {
    await dbRun(db, 'DELETE FROM maintenance_records WHERE asset_id LIKE ?', [`${SAMPLE_ID_PREFIX}%`]);
    await dbRun(db, 'DELETE FROM documents WHERE asset_id LIKE ?', [`${SAMPLE_ID_PREFIX}%`]);
    await dbRun(db, 'DELETE FROM asset_photos WHERE asset_id LIKE ?', [`${SAMPLE_ID_PREFIX}%`]);
    await dbRun(db, 'DELETE FROM assets WHERE id LIKE ?', [`${SAMPLE_ID_PREFIX}%`]);
    const now = Date.now();
    for (const item of items) {
      await insertAssetRow(db, item.id, item.input, item.input.photoUrl, undefined);
      for (const [position, uri] of item.extraPhotos.entries()) {
        await dbRun(db, 'INSERT INTO asset_photos (id, asset_id, uri, position, created_at) VALUES (?, ?, ?, ?, ?)', [
          `${item.id}-photo-${position + 2}`,
          item.id,
          uri,
          position,
          now,
        ]);
      }
    }
  });
  return items.length;
}
