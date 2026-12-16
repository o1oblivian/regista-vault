import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { scopeAssets } from '@/features/records/recordScope';
import { parseCsv } from '@/lib/csv';
import type { Asset } from '@/types/asset';

import { buildCollectionCsv } from './collectionCsv';
import { parseCollectionCsv } from './collectionImport';

function asset(overrides: Partial<Asset> = {}): Asset {
  return {
    id: 'a1',
    name: 'Laptop',
    brand: 'Apple',
    modelNumber: 'A1',
    category: 'tech',
    purchasePrice: 1000,
    currency: 'AUD',
    purchaseDate: '2026-02-01',
    warrantyEndDate: '2027-02-01',
    photoUrl: '',
    location: 'Home office',
    status: 'verified',
    specs: {},
    ...overrides,
  };
}

const items = [
  asset({ id: 'w1', name: 'Work phone', recordClass: 'work', taxClaimable: true, workUsePct: 70 }),
  asset({ id: 's1', name: 'School laptop', recordClass: 'school', taxClaimable: true, workUsePct: 80 }),
  asset({ id: 's2', name: 'Uniform', recordClass: 'school' }),
  asset({ id: 'p1', name: 'Sofa', recordClass: 'personal' }),
];

describe('collection CSV', () => {
  it('says how each item is filed, whether it is claimable, and its share of use', () => {
    const rows = parseCsv(buildCollectionCsv(items));
    const header = rows[0] ?? [];
    const filed = header.indexOf('Filed as');
    const claimable = header.indexOf('Tax deductible / claimable');
    const use = header.indexOf('Use % (owner-recorded)');
    assert.ok(filed > 0 && claimable > filed && use > claimable);

    assert.deepEqual([rows[1]?.[filed], rows[1]?.[claimable], rows[1]?.[use]], ['Work / Business', 'Yes', '70']);
    assert.deepEqual([rows[2]?.[filed], rows[2]?.[claimable], rows[2]?.[use]], ['School / Kids', 'Yes', '80']);
    assert.deepEqual([rows[3]?.[filed], rows[3]?.[claimable], rows[3]?.[use]], ['School / Kids', '', '100']);
    assert.deepEqual([rows[4]?.[filed], rows[4]?.[claimable], rows[4]?.[use]], ['Personal', '', '']);

    const business = header.indexOf('Business name');
    const exGst = header.indexOf('Ex-GST cost');
    const claimableGst = header.indexOf('GST / VAT claimable');
    const tagged = parseCsv(
      buildCollectionCsv(
        [asset({ recordClass: 'work', taxClaimable: true, workUsePct: 100, specs: { 'Asset tag': 'AT-1' } })],
        'North Workshop'
      )
    );
    assert.equal(tagged[1]?.[business], 'North Workshop');
    assert.equal(tagged[1]?.[exGst], '909.09');
    assert.equal(tagged[1]?.[claimableGst], '90.91');
    assert.equal(tagged[1]?.[header.indexOf('Asset tag')], 'AT-1');
    assert.equal(rows[4]?.[business], '');
    assert.equal(rows[4]?.[exGst], '');
  });

  it('exports only the School / Kids items for a School export', () => {
    const rows = parseCsv(buildCollectionCsv(scopeAssets(items, { scope: 'school', claimableOnly: false })));
    assert.deepEqual(rows.slice(1).map((row) => row[0]), ['School laptop', 'Uniform']);
  });

  it('exports only the claimable School / Kids items for a School claimable export', () => {
    const rows = parseCsv(buildCollectionCsv(scopeAssets(items, { scope: 'school', claimableOnly: true })));
    assert.deepEqual(rows.slice(1).map((row) => row[0]), ['School laptop']);
  });

  it('exports only the Work / Business items for a Work export', () => {
    const rows = parseCsv(buildCollectionCsv(scopeAssets(items, { scope: 'work', claimableOnly: false })));
    assert.deepEqual(rows.slice(1).map((row) => row[0]), ['Work phone']);
  });

  it('still imports back, because the importer ignores the filing columns', () => {
    const { items: imported, problems } = parseCollectionCsv(buildCollectionCsv(scopeAssets(items, { scope: 'school', claimableOnly: false })));
    assert.deepEqual(problems, []);
    assert.deepEqual(imported.map((item) => item.name), ['School laptop', 'Uniform']);
  });
});
