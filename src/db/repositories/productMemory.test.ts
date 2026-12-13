import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { rememberedListing, rememberedListingsFor } from '@/features/catalog/online/rememberedListings';
import { resolveScan } from '@/features/scan/scanResolution';
import { createTestDb } from '@/test/sqliteTestDb';

import { runMigrations } from '../connection';
import { MIGRATIONS } from '../migrations';
import { recallByQuery, recallProduct, rememberFromItem, rememberProduct } from './productMemory';

async function freshDb() {
  const test = createTestDb();
  await runMigrations(test.db, MIGRATIONS);
  return test.db;
}

const SHOE = { name: 'Saucony Progrid Omni 9', brand: 'Saucony', modelNumber: 'S101835-1003', category: 'footwear' as const };

describe('product memory', () => {
  it('recalls a product by its barcode, with or without a leading zero', async () => {
    const db = await freshDb();
    await rememberProduct(db, { barcode: '0194252098431' }, SHOE);
    assert.deepEqual(await recallProduct(db, { barcode: '0194252098431' }), SHOE);
    assert.deepEqual(await recallProduct(db, { barcode: '194252098431' }), SHOE);
    assert.equal(await recallProduct(db, { barcode: '0194252098432' }), null);
  });

  it('recalls a product scanned as a UPC-A when the next scan reports it as an EAN-13, and the reverse', async () => {
    const db = await freshDb();
    await rememberProduct(db, { barcode: '036000291452' }, SHOE);
    assert.deepEqual(await recallProduct(db, { barcode: '0036000291452' }), SHOE);
    await rememberProduct(db, { barcode: '04006381333931' }, { ...SHOE, name: 'Other' });
    assert.equal((await recallProduct(db, { barcode: '4006381333931' }))?.name, 'Other');
  });

  it('recalls a product by its model number, however it is punctuated or cased', async () => {
    const db = await freshDb();
    await rememberProduct(db, { modelNumber: 'S101835-1003' }, SHOE);
    assert.equal((await recallProduct(db, { modelNumber: 's101835 1003' }))?.name, 'Saucony Progrid Omni 9');
  });

  it('prefers the barcode, and falls back to the model when the barcode is not known', async () => {
    const db = await freshDb();
    await rememberProduct(db, { barcode: '0194252098431' }, { ...SHOE, name: 'By barcode' });
    await rememberProduct(db, { modelNumber: 'S101835-1003' }, { ...SHOE, name: 'By model' });
    assert.equal((await recallProduct(db, { barcode: '0194252098431', modelNumber: 'S101835-1003' }))?.name, 'By barcode');
    assert.equal((await recallProduct(db, { barcode: '0000000000000', modelNumber: 'S101835-1003' }))?.name, 'By model');
  });

  it('keeps the last correction the owner made', async () => {
    const db = await freshDb();
    await rememberProduct(db, { barcode: '0194252098431' }, SHOE);
    await rememberProduct(db, { barcode: '0194252098431' }, { ...SHOE, name: 'Saucony Omni 9 (mine)' });
    assert.equal((await recallProduct(db, { barcode: '0194252098431' }))?.name, 'Saucony Omni 9 (mine)');
  });

  it('finds a remembered model among the words of a search', async () => {
    const db = await freshDb();
    await rememberProduct(db, { modelNumber: 'S101835-1003' }, SHOE);
    assert.equal((await recallByQuery(db, 'Saucony S101835-1003'))?.brand, 'Saucony');
    assert.equal(await recallByQuery(db, 'Saucony something else'), null);
  });

  it('does not key on a short or digit-less model, or on a short number', async () => {
    const db = await freshDb();
    await rememberProduct(db, { barcode: '12345', modelNumber: 'Omni' }, SHOE);
    assert.equal(await recallProduct(db, { barcode: '12345' }), null);
    assert.equal(await recallProduct(db, { modelNumber: 'Omni' }), null);
  });

  it('ignores a nameless product and a stored value it cannot read', async () => {
    const db = await freshDb();
    await rememberProduct(db, { barcode: '0194252098431' }, { ...SHOE, name: '  ' });
    assert.equal(await recallProduct(db, { barcode: '0194252098431' }), null);
    await db.runAsync('INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)', ['mine:code:194252098431', '{not json']);
    assert.equal(await recallProduct(db, { barcode: '0194252098431' }), null);
    await db.runAsync('INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)', ['mine:code:194252098431', '{"name":"X","category":"spaceships"}']);
    assert.equal(await recallProduct(db, { barcode: '0194252098431' }), null);
  });

  it('learns from a saved item through its Barcode spec, and not from demo data', async () => {
    const db = await freshDb();
    await rememberFromItem(db, { ...SHOE, specs: { Barcode: '0194252098431', Size: 'US 10' } });
    assert.equal((await recallProduct(db, { barcode: '0194252098431' }))?.name, SHOE.name);
    await rememberFromItem(db, { ...SHOE, name: 'Demo', modelNumber: 'DEMO-0001', specs: { Barcode: '0000011111116', Source: 'Demo data' } });
    assert.equal(await recallProduct(db, { barcode: '0000011111116' }), null);
  });
});

describe('a scan uses what the owner filed before', () => {
  it('fills a repeat scan of a barcode no catalog knows, without asking the network', async () => {
    const db = await freshDb();
    await rememberFromItem(db, { ...SHOE, specs: { Barcode: '0194252098431' } });
    const scan = await resolveScan('0194252098431', {
      lookupBarcode: (code: string) => rememberedListing(db, code),
      searchProducts: (query: string) => rememberedListingsFor(db, query),
      fetchPage: async () => null,
      lookupCatalog: async () => null,
    });
    assert.equal(scan.name, 'Saucony Progrid Omni 9');
    assert.equal(scan.brand, 'Saucony');
    assert.equal(scan.category, 'footwear');
    assert.equal(scan.lookup?.status, 'found');
  });

  it('files the repeat scan in the category the owner chose last time, for any category', async () => {
    const db = await freshDb();
    await rememberFromItem(db, {
      name: 'Apple iPhone 16 Pro Max',
      brand: 'Apple',
      modelNumber: 'A3295',
      category: 'electronics',
      specs: { Barcode: '0194253397441' },
    });
    const scan = await resolveScan('0194253397441', { lookupBarcode: (code: string) => rememberedListing(db, code), fetchPage: async () => null, lookupCatalog: async () => null });
    assert.equal(scan.category, 'electronics');
  });
});
