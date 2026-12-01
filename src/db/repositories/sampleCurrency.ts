import type { SQLiteDatabase } from 'expo-sqlite';

import { DEMO_ITEMS } from '@/data/demoCollection';
import { SEED_ASSETS } from '@/data/seedData';
import { toCents } from '@/lib/money';

import { dbFirst, dbRun, dbTransaction } from '../query';

const MARKER = 'fx.sampleRestored.v1';

/**
 * An earlier build relabelled (and at one point converted) every item whenever the currency changed, which left
 * the sample items with a price and currency that no longer matched. Puts each sample item back to what it was
 * bought for, once. Items the owner added themselves are never touched.
 */
export async function restoreSampleOriginals(db: SQLiteDatabase): Promise<void> {
  if (await dbFirst(db, 'SELECT 1 FROM app_meta WHERE key = ?', [MARKER])) return;

  await dbTransaction(db, async () => {
    for (const seed of SEED_ASSETS) {
      await dbRun(db, 'UPDATE assets SET purchase_price_cents = ?, currency = ? WHERE id = ?', [
        toCents(seed.purchasePrice),
        seed.currency,
        seed.id,
      ]);
    }
    for (const item of DEMO_ITEMS) {
      await dbRun(db, 'UPDATE assets SET purchase_price_cents = ?, currency = ? WHERE id = ?', [
        toCents(item.price),
        'AUD',
        item.id,
      ]);
    }
    await dbRun(db, 'INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)', [MARKER, '1']);
  });
}
