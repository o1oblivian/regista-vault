import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { runMigrations } from '@/db/connection';
import { MIGRATIONS } from '@/db/migrations';
import {
  scheduleRecurringService,
  clearRecurringService,
  serviceDateProblem,
  updatePurchaseDetails,
} from '@/db/repositories/intake';
import { lookupWithCache } from '@/features/catalog/online/barcodeCache';
import { addDaysIso, todayIso } from '@/lib/dates';
import { createTestDb } from '@/test/sqliteTestDb';
import type { Asset } from '@/types/asset';

import { brandSupportEmail, buildClaimEmail, claimFiles, claimRecipients } from './logic/claimEmail';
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
    const email = buildClaimEmail(asset(), 'Oblivian', { receiptAttached: true, warrantyAttached: true });
    assert.equal(email.subject, 'Warranty Claim: Leica M11 Rangefinder Camera - S/N: 5130471');
    assert.match(email.body, /Hello Support Team,/);
    assert.match(email.body, /purchased on 2 Nov 2025:/);
    assert.match(email.body, /- Product: Leica M11 Rangefinder Camera/);
    assert.equal(email.body.includes('Leica Leica'), false);
    assert.match(email.body, /- Model: M11/);
    assert.match(email.body, /- Serial Number: 5130471/);
    assert.match(email.body, /- Price Paid: .* AUD/);
    assert.match(email.body, /\[Please describe the fault here\]/);
    assert.match(email.body, /Attached is my proof of purchase \/ receipt\./);
    assert.match(email.body, /The warranty card is attached\./);
    assert.ok(email.body.endsWith('Oblivian'));
  });

  it('names a product once when the brand is already in the name, and both when it is not', () => {
    const repeated = buildClaimEmail(asset({ brand: 'Ninja', name: 'Ninja DB351SDANZ' }), 'Sam');
    const separate = buildClaimEmail(asset({ brand: 'Ninja', name: 'DB351SDANZ' }), 'Sam');
    assert.equal(repeated.subject.startsWith('Warranty Claim: Ninja DB351SDANZ'), true);
    assert.equal(repeated.body.includes('Ninja Ninja'), false);
    assert.match(separate.body, /- Product: Ninja DB351SDANZ/);
  });

  it('leaves a blank for a missing serial and omits a name and a receipt that are not on file', () => {
    const email = buildClaimEmail(asset({ serialNumber: undefined }), undefined);
    assert.match(email.subject, /S\/N: not recorded$/);
    assert.match(email.body, /- Serial Number: not recorded/);
    assert.match(email.body, /Proof of purchase is not attached\./);
    assert.equal(email.body.includes('Attached is my proof of purchase'), false);
    assert.equal(email.body.includes('[User Name]'), false);
    assert.ok(email.body.trimEnd().endsWith('Kind regards,'));
  });

  it('writes to the shop when an email was saved, and to the brand otherwise', () => {
    assert.deepEqual(claimRecipients({ store: 'claims@jbhifi.com.au', brand: 'Ninja' }), ['claims@jbhifi.com.au']);
    assert.deepEqual(claimRecipients({ store: 'Bought at JB Hi-Fi, claims@jbhifi.com.au', brand: 'Ninja' }), ['claims@jbhifi.com.au']);
    assert.deepEqual(claimRecipients({ store: 'JB Hi-Fi', brand: "De'Longhi" }), ['support@delonghi.com']);
    assert.equal(brandSupportEmail('Ninja'), 'support@ninja.com');
    assert.deepEqual(claimRecipients({ store: 'JB Hi-Fi', brand: '' }), []);
    assert.deepEqual(claimRecipients({ store: 'Bunnings', brand: 'Bosch' }), ['customersupport@bunnings.com.au']);
    assert.deepEqual(claimRecipients({ store: 'Officeworks', brand: 'Sony', specs: { 'Support email': 'support@officeworks.com.au' } }), [
      'support@officeworks.com.au',
    ]);
    assert.deepEqual(claimRecipients({ store: 'Corner shop', brand: 'Sony', specs: { 'Support email': 'repairs@cornershop.example' } }), [
      'repairs@cornershop.example',
    ]);
  });

  it('attaches the saved receipt and warranty files, and skips another item and a remote link', () => {
    const files = claimFiles(asset({ receiptUrl: 'file:///receipt.jpg' }), [
      { id: 'card', assetId: 'a1', kind: 'warranty', title: 'Card', fileUri: 'file:///card.jpg', createdAt: 1 },
      { id: 'pdf', assetId: 'a1', kind: 'receipt', title: 'Invoice', fileUri: 'file:///invoice.pdf', createdAt: 1 },
      { id: 'web', assetId: 'a1', kind: 'receipt', title: 'Link', fileUri: 'https://example.com/invoice.pdf', createdAt: 1 },
      { id: 'other', assetId: 'a2', kind: 'receipt', title: 'Other', fileUri: 'file:///other.pdf', createdAt: 1 },
    ]);
    assert.deepEqual(
      files.map((file) => file.uri),
      ['file:///receipt.jpg', 'file:///invoice.pdf', 'file:///card.jpg']
    );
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

  it('asks again when the saved product has no photo, and keeps it when the next lookup fails', async () => {
    const { db } = await freshDb();
    const thin = { id: '111', title: 'Thin', brand: '', model: '', categoryPath: '' };
    const full = { ...thin, imageUrl: 'https://cdn.example/full.jpg', description: 'A full carton.' };
    let calls = 0;
    const first = await lookupWithCache(db, '111', async () => {
      calls += 1;
      return thin;
    });
    const second = await lookupWithCache(db, '111', async () => {
      calls += 1;
      return full;
    });
    const third = await lookupWithCache(db, '111', async () => {
      calls += 1;
      return full;
    });
    assert.equal(first?.product.imageUrl, undefined);
    assert.equal(second?.product.imageUrl, full.imageUrl);
    assert.equal(second?.product.description, 'A full carton.');
    assert.equal(third?.fromCache, true);
    assert.equal(calls, 2);

    const kept = await lookupWithCache(db, '222', async () => thin);
    const fallback = await lookupWithCache(db, '222', async () => {
      throw new Error('down');
    });
    assert.equal(fallback?.fromCache, true);
    assert.equal(fallback?.product.title, kept?.product.title);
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

  it('moves a standard warranty with the confirmed purchase date, and leaves a typed-in one alone', async () => {
    const { db, raw } = await freshDb();
    const warrantyEnd = () => (raw.prepare('SELECT warranty_end_date AS w FROM assets WHERE id = ?').get('a1') as { w: string }).w;
    // The item was saved with a two-year warranty from 2025-11-02. The receipt says it was bought a year earlier.
    await updatePurchaseDetails(db, 'a1', { price: 100, date: '2024-11-02' });
    assert.equal(warrantyEnd(), '2026-11-02');
    // A date from a warranty card is not a standard term from the purchase date, so a later correction keeps it.
    raw.prepare('UPDATE assets SET warranty_end_date = ? WHERE id = ?').run('2027-03-09', 'a1');
    await updatePurchaseDetails(db, 'a1', { price: 100, date: '2024-12-01' });
    assert.equal(warrantyEnd(), '2027-03-09');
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

  it('starts a custom schedule on the date the owner picked, then repeats at the interval', async () => {
    const { db, raw } = await freshDb();
    const picked = addDaysIso(todayIso(), 45);
    const due = await scheduleRecurringService(db, 'a1', 60, picked);
    assert.equal(due, picked);
    const asset = () =>
      raw.prepare('SELECT maintenance_interval_days AS i, next_service_date AS n FROM assets WHERE id = ?').get('a1') as {
        i: number | null;
        n: string | null;
      };
    assert.deepEqual({ ...asset() }, { i: 60, n: picked });
    // One pending service, moved rather than doubled, when the date is picked again.
    const later = addDaysIso(todayIso(), 100);
    await scheduleRecurringService(db, 'a1', 60, later);
    assert.equal((raw.prepare('SELECT COUNT(*) AS n FROM maintenance_records WHERE asset_id = ?').get('a1') as { n: number }).n, 1);
    assert.equal(asset().n, later);
  });

  it('allows a first service today, and refuses a date that has passed or is not a date', async () => {
    const { db } = await freshDb();
    assert.equal(await scheduleRecurringService(db, 'a1', 30, todayIso()), todayIso());
    await assert.rejects(() => scheduleRecurringService(db, 'a1', 30, addDaysIso(todayIso(), -1)), /already passed/);
    await assert.rejects(() => scheduleRecurringService(db, 'a1', 30, '2026-02-31'), /calendar/);
    await assert.rejects(() => scheduleRecurringService(db, 'a1', 30, ''), /calendar/);
  });
});

describe('serviceDateProblem', () => {
  it('accepts today and later, and says why anything else cannot be used', () => {
    assert.equal(serviceDateProblem('2026-12-13', '2026-12-13'), undefined);
    assert.equal(serviceDateProblem('2027-06-01', '2026-12-13'), undefined);
    assert.match(serviceDateProblem('2026-12-12', '2026-12-13') ?? '', /already passed/);
    assert.match(serviceDateProblem('13/12/2026', '2026-12-13') ?? '', /calendar/);
    assert.match(serviceDateProblem('', '2026-12-13') ?? '', /calendar/);
  });
});
