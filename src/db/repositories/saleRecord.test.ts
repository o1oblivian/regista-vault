import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { rowToAsset } from '@/db/mappers';
import { createTestDb } from '@/test/sqliteTestDb';

import { runMigrations } from '../connection';
import { MIGRATIONS } from '../migrations';
import type { AssetRow } from '../rows';
import { markListed, markSold, snoozeListingCheck } from './saleRecord';

const NOW = 1_800_000_000_000;
const DAY = 24 * 60 * 60 * 1000;

async function setup() {
  const { db, raw } = createTestDb();
  await runMigrations(db, MIGRATIONS);
  raw
    .prepare(
      `INSERT INTO assets (id, name, brand, model_number, category, purchase_price_cents, purchase_date,
        warranty_end_date, photo_uri, location, created_at, updated_at)
       VALUES ('a1', 'Barista', 'Breville', 'BES881', 'appliances', 189900, '2025-08-20', '2027-08-20', '', 'Kitchen', ?, ?)`,
    )
    .run(NOW, NOW);
  return { db, raw };
}

function read(raw: ReturnType<typeof createTestDb>['raw']) {
  return rowToAsset(raw.prepare('SELECT * FROM assets WHERE id = ?').get('a1') as unknown as AssetRow);
}

describe('sale record', () => {
  it('lists an item, snoozes the check-in, then records the sale without removing it', async () => {
    const { db, raw } = await setup();

    await markListed(db, 'a1', { platform: 'facebook', price: 550, at: NOW });
    let asset = read(raw);
    assert.equal(asset.listingStatus, 'listed');
    assert.equal(asset.listedPlatform, 'facebook');
    assert.equal(asset.listedPrice, 550);
    assert.equal(asset.listingCheckAt, NOW + 3 * DAY);
    assert.equal(asset.location, 'Kitchen');

    await snoozeListingCheck(db, 'a1', NOW, NOW + 3 * DAY);
    asset = read(raw);
    assert.equal(asset.listingStatus, 'listed');
    assert.equal(asset.listingCheckAt, NOW + 7 * DAY);
    assert.equal(asset.listedPrice, 550);

    await markSold(db, 'a1', { price: 480, at: NOW + 10 * DAY, platform: 'facebook' });
    asset = read(raw);
    assert.equal(asset.listingStatus, 'sold');
    assert.equal(asset.soldPrice, 480);
    assert.equal(asset.soldPlatform, 'facebook');
    const stored = raw.prepare('SELECT deleted_at AS deletedAt FROM assets WHERE id = ?').get('a1') as { deletedAt: number | null };
    assert.equal(stored.deletedAt, null);

    await markListed(db, 'a1', { platform: 'ebay', price: 999, at: NOW + 11 * DAY });
    asset = read(raw);
    assert.equal(asset.listingStatus, 'sold');
    assert.equal(asset.listedPlatform, 'facebook');
  });
});
