import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { runMigrations } from '@/db/connection';
import { MIGRATIONS } from '@/db/migrations';
import { createTestDb } from '@/test/sqliteTestDb';

import { cacheProduct, getCachedProduct, lookupWithCache } from './barcodeCache';
import type { OnlineProduct } from './upcItemDb';

async function freshDb() {
  const test = createTestDb();
  await runMigrations(test.db, MIGRATIONS);
  return test.db;
}

const KETTLE: OnlineProduct = { id: '036000291452', title: 'Kettle', brand: 'Acme', model: 'KT100', categoryPath: 'Kitchen', imageUrl: 'https://img.example/k.jpg' };

describe('the product cache', () => {
  it('shares one entry between a UPC-A and the same number as an EAN-13', async () => {
    const db = await freshDb();
    await cacheProduct(db, '036000291452', KETTLE);
    assert.equal((await getCachedProduct(db, '0036000291452'))?.title, 'Kettle');
    assert.equal((await getCachedProduct(db, ' 036000291452 '))?.title, 'Kettle');
    assert.equal(await getCachedProduct(db, '4006381333931'), null);
  });

  it('still finds an entry saved before keys were normalised', async () => {
    const db = await freshDb();
    await db.runAsync('INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)', ['barcode:036000291452', JSON.stringify(KETTLE)]);
    assert.equal((await getCachedProduct(db, '036000291452'))?.title, 'Kettle');
  });

  it('does not ask the catalogs again for a product it holds with a photo, whichever way the pack reports it', async () => {
    const db = await freshDb();
    let asked = 0;
    const remote = async () => {
      asked += 1;
      return KETTLE;
    };
    const first = await lookupWithCache(db, '036000291452', remote);
    const second = await lookupWithCache(db, '0036000291452', remote);
    assert.equal(first?.fromCache, false);
    assert.equal(second?.fromCache, true);
    assert.equal(asked, 1);
  });
});
