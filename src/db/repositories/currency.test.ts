import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { runMigrations } from '@/db/connection';
import { MIGRATIONS } from '@/db/migrations';
import { rowToAsset } from '@/db/mappers';
import type { AssetRow } from '@/db/rows';
import { setRateTable } from '@/lib/exchange';
import { getActiveCurrency, setActiveCurrency } from '@/lib/money';
import { createTestDb } from '@/test/sqliteTestDb';

import { adoptDeviceCurrency, changeCurrency, getCurrency } from './currency';

const NOW = 1_800_000_000_000;

async function dbWithAsset() {
  const { db, raw } = createTestDb();
  await runMigrations(db, MIGRATIONS);
  raw
    .prepare(
      `INSERT INTO assets (id, name, brand, model_number, category, purchase_price_cents, currency, purchase_date,
        warranty_end_date, photo_uri, location, created_at, updated_at)
       VALUES ('a1', 'Sofa', 'B', 'M', 'furniture', 150000, 'AUD', '2026-01-01', '2028-01-01', '', 'Lounge', ?, ?)`
    )
    .run(NOW, NOW);
  return { db, raw };
}

describe('home currency', () => {
  it('keeps what was paid, and shows it converted to the home currency', async () => {
    const { db, raw } = await dbWithAsset();
    const before = getActiveCurrency();
    setRateTable({ asOf: '2026-01-01T00:00:00.000Z', rates: { USD: 1, AUD: 1.5, NZD: 1.8 } });

    await changeCurrency(db, 'NZD');

    assert.equal(getActiveCurrency(), 'NZD');
    assert.equal(await getCurrency(db), 'NZD');
    const stored = raw.prepare("SELECT purchase_price_cents AS p, currency FROM assets WHERE id = 'a1'").get() as { p: number; currency: string };
    assert.deepEqual({ ...stored }, { p: 150000, currency: 'AUD' }, 'the stored price and currency are untouched');

    const asset = rowToAsset(raw.prepare("SELECT * FROM assets WHERE id = 'a1'").get() as unknown as AssetRow);
    assert.equal(asset.purchasePrice, 1800, '1,500 AUD at 1.5 AUD and 1.8 NZD per USD');
    assert.equal(asset.currency, 'NZD');
    assert.equal(asset.originalPrice, 1500);
    assert.equal(asset.originalCurrency, 'AUD');

    await changeCurrency(db, 'AUD');
    assert.equal(rowToAsset(raw.prepare("SELECT * FROM assets WHERE id = 'a1'").get() as unknown as AssetRow).purchasePrice, 1500, 'switching back is exact');
    await assert.rejects(changeCurrency(db, 'XYZ'));
    setActiveCurrency(before);
  });

  it("takes the phone's currency only when nothing is saved yet", async () => {
    const { db } = await dbWithAsset();
    const before = getActiveCurrency();

    await adoptDeviceCurrency(db, 'GBP');
    assert.equal(await getCurrency(db), 'GBP');

    await adoptDeviceCurrency(db, 'USD');
    assert.equal(await getCurrency(db), 'GBP', 'a saved choice is never overridden');
    setActiveCurrency(before);
  });
});
