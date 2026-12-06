import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { runMigrations } from '@/db/connection';
import { MIGRATIONS } from '@/db/migrations';
import { scheduleRecurringService, clearRecurringService, updatePurchaseDetails } from '@/db/repositories/intake';
import { addDaysIso, todayIso } from '@/lib/dates';
import { createTestDb } from '@/test/sqliteTestDb';
import type { Asset } from '@/types/asset';

import { lookupWithCache } from '../catalog/online/barcodeCache';
import { buildClaimEmail, providerRecipients } from './logic/claimEmail';
import {
  addResaleEstimate,
  getResaleHistory,
  isResaleCategory,
  parseDollars,
  resaleSearchUrl,
  retentionPercent,
} from './resale/resale';

const asset = (overrides: Partial<Asset> = {}): Asset => ({
  id: 'a1',
  name: 'Leica M11 Rangefinder Camera',
  brand: 'Leica',
  modelNumber: 'M11',
  category: 'cameras',
  serialNumber: '5130471',
  purchasePrice: 8995,
  currency: 'AUD',
  purchaseDate: '2025-11-02',
  warrantyEndDate: '2027-11-02',
  store: 'Leica Store Sydney',
  photoUrl: '',
  location: 'Studio',
  status: 'unverified',
  specs: {},
  ...overrides,
});

async function freshDb() {
  const test = createTestDb();
  await runMigrations(test.db, MIGRATIONS);
  test.raw
    .prepare(
      `INSERT INTO assets (id, name, brand, model_number, category, purchase_price_cents, purchase_date,
        warranty_end_date, photo_uri, location, created_at, updated_at)
       VALUES ('a1', 'Leica M11', 'Leica', 'M11', 'cameras', 899500, '2025-11-02', '2027-11-02', '', 'Studio', 1, 1)`
    )
    .run();
  return test;
}

describe('warranty claim email', () => {
  it('fills the subject and body from the item', () => {
    const email = buildClaimEmail(asset(), 'Oblivian', '2026-06-01');
    assert.equal(email.subject, 'Warranty Claim: Leica M11 - Serial #5130471');
    assert.match(email.body, /- Product: Leica M11/);
    assert.match(email.body, /- Retailer \/ Supplier: Leica Store Sydney/);
    assert.match(email.body, /- Warranty Status: Valid until/);
    assert.match(email.body, /\[Please describe the issue or malfunction here\]/);
    assert.ok(email.body.endsWith('Oblivian'));
  });

  it('says so when the warranty has ended, and when details are missing', () => {
    const email = buildClaimEmail(asset({ serialNumber: undefined, store: undefined }), undefined, '2030-01-01');
    assert.match(email.body, /Warranty Status: Expired on/);
    assert.match(email.subject, /Serial #not recorded/);
    assert.ok(email.body.endsWith('[Your name]'));
  });

  it('uses the provider as the recipient only when it is an email address', () => {
    assert.deepEqual(providerRecipients('claims@leica.com'), ['claims@leica.com']);
    assert.deepEqual(providerRecipients('Leica Camera AG (2 years)'), []);
    assert.deepEqual(providerRecipients(undefined), []);
  });
});

describe('resale check', () => {
  it('offers an estimated resale for every category, including ones that hold value poorly', () => {
    for (const category of ['watches', 'cameras', 'tech', 'audio', 'bags', 'machinery', 'appliances', 'furniture'] as const) {
      assert.ok(isResaleCategory(category));
    }
  });

  it('searches Chrono24 for watches and eBay sold listings for the rest, without repeating words', () => {
    const watch = resaleSearchUrl({ brand: 'Rolex', modelNumber: '126610LN', name: 'Rolex Submariner Date', category: 'watches' });
    assert.match(watch, /^https:\/\/www\.chrono24\.com\.au\/search\/index\.htm\?query=Rolex%20126610LN$/);
    const camera = resaleSearchUrl({ brand: 'Leica', modelNumber: 'Leica M11', name: 'x', category: 'cameras' });
    assert.match(camera, /ebay\.com\.au.*_nkw=Leica%20M11&LH_Sold=1&LH_Complete=1/);
  });

  it('works out retention and parses typed amounts', () => {
    assert.equal(retentionPercent(10000, 8200), 82);
    assert.equal(retentionPercent(0, 100), null);
    assert.equal(parseDollars('$1,250.50'), 1250.5);
    assert.equal(parseDollars('abc'), null);
    assert.equal(parseDollars('0'), null);
  });

  it('keeps a history of estimates, one per day', async () => {
    const { db } = await freshDb();
    await addResaleEstimate(db, 'a1', { at: '2026-01-01', value: 8000 });
    await addResaleEstimate(db, 'a1', { at: '2026-02-01', value: 7800 });
    await addResaleEstimate(db, 'a1', { at: '2026-02-01', value: 7700 });
    assert.deepEqual(await getResaleHistory(db, 'a1'), [
      { at: '2026-01-01', value: 8000 },
      { at: '2026-02-01', value: 7700 },
    ]);
    assert.deepEqual(await getResaleHistory(db, 'other'), []);
  });
});

describe('barcode cache', () => {
  const product = { id: '0123456789012', title: 'Sonos Era 300', brand: 'Sonos', model: 'E30G1', categoryPath: '', imageUrl: 'https://x/y.jpg' };

  it('asks the remote once, then answers from the device', async () => {
    const { db } = await freshDb();
    let calls = 0;
    const remote = async () => {
      calls += 1;
      return product;
    };
    const first = await lookupWithCache(db, '0123456789012', remote);
    const second = await lookupWithCache(db, '0123456789012', remote);
    assert.equal(first?.fromCache, false);
    assert.equal(second?.fromCache, true);
    assert.equal(second?.product.title, 'Sonos Era 300');
    assert.equal(calls, 1);
  });

  it('does not cache an unknown barcode', async () => {
    const { db } = await freshDb();
    let calls = 0;
    const remote = async () => {
      calls += 1;
      return null;
    };
    assert.equal(await lookupWithCache(db, '999', remote), null);
    assert.equal(await lookupWithCache(db, '999', remote), null);
    assert.equal(calls, 2);
  });
});

describe('guided intake saves', () => {
  it('confirms purchase details from the receipt', async () => {
    const { db, raw } = await freshDb();
    await updatePurchaseDetails(db, 'a1', { price: 8500.5, date: '2025-11-03', store: ' Leica Store ' });
    const row = raw.prepare('SELECT purchase_price_cents AS c, purchase_date AS d, store AS s FROM assets WHERE id = ?').get('a1') as {
      c: number;
      d: string;
      s: string;
    };
    assert.deepEqual({ ...row }, { c: 850050, d: '2025-11-03', s: 'Leica Store' });
    await assert.rejects(() => updatePurchaseDetails(db, 'a1', { price: 0, date: '2025-11-03' }));
    await assert.rejects(() => updatePurchaseDetails(db, 'a1', { price: 10, date: '3/11/2025' }));
  });

  it('schedules the first service and moves it when the interval changes, then clears it', async () => {
    const { db, raw } = await freshDb();
    const due = await scheduleRecurringService(db, 'a1', 180);
    assert.equal(due, addDaysIso(todayIso(), 180));
    const asset = () =>
      raw.prepare('SELECT maintenance_interval_days AS i, next_service_date AS n FROM assets WHERE id = ?').get('a1') as {
        i: number | null;
        n: string | null;
      };
    assert.deepEqual({ ...asset() }, { i: 180, n: due });

    await scheduleRecurringService(db, 'a1', 90);
    assert.equal((raw.prepare('SELECT COUNT(*) AS n FROM maintenance_records WHERE asset_id = ?').get('a1') as { n: number }).n, 1);
    assert.equal(asset().n, addDaysIso(todayIso(), 90));

    await assert.rejects(() => scheduleRecurringService(db, 'a1', 0));
    await assert.rejects(() => scheduleRecurringService(db, 'a1', 1.5));

    await clearRecurringService(db, 'a1');
    assert.deepEqual({ ...asset() }, { i: null, n: null });
  });
});
