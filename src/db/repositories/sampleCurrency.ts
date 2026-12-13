import type { SQLiteDatabase } from 'expo-sqlite';

import { toCents } from '@/lib/money';

import { dbFirst, dbRun, dbTransaction } from '../query';

const MARKER = 'fx.sampleRestored.v1';

/**
 * The price and currency each sample item was first loaded with, by id: the six showcase items
 * (`seed-`) and the developer demo collection (`demo-`). The loaders are gone, but a phone that still holds
 * those rows needs them put right once.
 */
const SAMPLE_ORIGINALS: readonly (readonly [id: string, price: number, currency: string])[] = [
  ['seed-rolex-submariner', 14500, 'AUD'],
  ['seed-leica-m11', 8995, 'AUD'],
  ['seed-lg-g3-oled', 3299, 'AUD'],
  ['seed-breville-barista', 1899, 'AUD'],
  ['seed-hermes-birkin', 24000, 'AUD'],
  ['seed-honda-eu2200i', 1200, 'AUD'],
  ['demo-footwear-1', 1850, 'AUD'],
  ['demo-footwear-2', 350, 'AUD'],
  ['demo-bags-1', 1150, 'AUD'],
  ['demo-watches-1', 9500, 'AUD'],
  ['demo-jewellery-1', 10400, 'AUD'],
  ['demo-electronics-1', 2199, 'AUD'],
  ['demo-accessories-1', 249, 'AUD'],
  ['demo-tech-1', 6999, 'AUD'],
  ['demo-cameras-1', 9898, 'AUD'],
  ['demo-audio-1', 2199, 'AUD'],
  ['demo-audio-2', 1648, 'AUD'],
  ['demo-machinery-1', 1099, 'AUD'],
  ['demo-appliances-2', 1099, 'AUD'],
  ['demo-mobility-1', 4800, 'AUD'],
  ['demo-fitness-1', 1490, 'AUD'],
  ['demo-gaming-1', 1199, 'AUD'],
  ['demo-gaming-2', 9800, 'AUD'],
  ['demo-outdoor-1', 699, 'AUD'],
  ['demo-instruments-1', 4200, 'AUD'],
  ['demo-eyewear-1', 420, 'AUD'],
  ['demo-furniture-1', 2395, 'AUD'],
  ['demo-furniture-2', 9800, 'AUD'],
  ['demo-fragrance-1', 320, 'AUD'],
  ['demo-apparel-1', 6800, 'AUD'],
  ['demo-collectibles-1', 1400, 'AUD'],
  ['demo-wine-1', 950, 'AUD'],
  ['demo-it-1', 6890, 'AUD'],
  ['demo-it-2', 1580, 'AUD'],
  ['demo-plant-1', 62500, 'AUD'],
  ['demo-trades-1', 1890, 'AUD'],
  ['demo-trades-2', 2450, 'AUD'],
  ['demo-vehicles-1', 68900, 'AUD'],
  ['demo-fitout-1', 7400, 'AUD'],
  ['demo-hospitality-1', 14900, 'AUD'],
  ['demo-retail-1', 540, 'AUD'],
  ['demo-studio-1', 2890, 'AUD'],
  ['demo-warehouse-1', 4350, 'AUD'],
  ['demo-security-1', 1650, 'AUD'],
  ['demo-facility-1', 3980, 'AUD'],
  ['demo-clinical-1', 2890, 'AUD'],
  ['demo-telecom-1', 780, 'AUD'],
  ['demo-testing-1', 1950, 'AUD'],
];

/**
 * An earlier build relabelled (and at one point converted) every item whenever the currency changed, which left
 * the sample items with a price and currency that no longer matched. Puts each sample item back to what it was
 * bought for, once. Items the owner added themselves are never touched.
 */
export async function restoreSampleOriginals(db: SQLiteDatabase): Promise<void> {
  if (await dbFirst(db, 'SELECT 1 FROM app_meta WHERE key = ?', [MARKER])) return;

  await dbTransaction(db, async () => {
    for (const [id, price, currency] of SAMPLE_ORIGINALS) {
      await dbRun(db, 'UPDATE assets SET purchase_price_cents = ?, currency = ? WHERE id = ?', [toCents(price), currency, id]);
    }
    await dbRun(db, 'INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)', [MARKER, '1']);
  });
}
