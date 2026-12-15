import type { SQLiteDatabase } from 'expo-sqlite';

import { buildSampleItems, SAMPLE_ID_PREFIX } from '@/domain/assets/sampleItems';
import { todayIso } from '@/lib/dates';

import { dbRun, dbTransaction } from '../query';
import { insertAssetRow } from './assetRow';

/**
 * Puts the four sample items on this phone, dated from today and priced in `currency`. Samples loaded before (one
 * removed to the bin, say) are replaced, so loading twice never doubles them. Returns how many were added.
 * Their ids start `seed-`, which is what keeps them out of sync, the free allowance and every export. They carry
 * no photos or files, so replacing them is a row delete.
 */
export async function loadSampleItems(db: SQLiteDatabase, currency: string, today: string = todayIso()): Promise<number> {
  const items = buildSampleItems(today, currency);
  await dbTransaction(db, async () => {
    await dbRun(db, 'DELETE FROM maintenance_records WHERE asset_id LIKE ?', [`${SAMPLE_ID_PREFIX}%`]);
    await dbRun(db, 'DELETE FROM documents WHERE asset_id LIKE ?', [`${SAMPLE_ID_PREFIX}%`]);
    await dbRun(db, 'DELETE FROM assets WHERE id LIKE ?', [`${SAMPLE_ID_PREFIX}%`]);
    for (const item of items) await insertAssetRow(db, item.id, item.input, '', undefined);
  });
  return items.length;
}
