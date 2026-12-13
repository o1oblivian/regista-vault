import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { isLuxuryAsset, luxuryAssets, provenanceGaps, provenanceOf, summariseLuxury } from '@/features/vault/luxury';
import type { Asset } from '@/types/asset';

import { recordAssets, showRecords, summariseRecords } from './recordsSummary';

const base = { id: 'a', purchaseDate: '2026-01-01', purchasePrice: 1000, category: 'tech' as const };

describe('work and school records', () => {
  const items = [
    { ...base, id: 'a', recordClass: 'work' as const, purchaseDate: '2026-01-01' },
    { ...base, id: 'b', recordClass: 'personal' as const },
    { ...base, id: 'c', recordClass: 'work' as const, purchaseDate: '2026-06-01' },
    { ...base, id: 'd' },
    { ...base, id: 'e', recordClass: 'school' as const, purchaseDate: '2026-02-01' },
    { ...base, id: 'f', recordClass: 'school' as const, purchaseDate: '2026-08-01' },
  ];

  it('lists only items filed as work, newest purchase first', () => {
    assert.deepEqual(recordAssets(items, 'work').map((item) => item.id), ['c', 'a']);
  });

  it('lists only items filed as school, newest purchase first, with none of the work items', () => {
    assert.deepEqual(recordAssets(items, 'school').map((item) => item.id), ['f', 'e']);
  });

  it('narrows a list to the claimable items for either file, and keeps the order', () => {
    const marked: (typeof base & Pick<Asset, 'recordClass' | 'taxClaimable'>)[] = [
      { ...base, id: 'w1', recordClass: 'work', taxClaimable: true },
      { ...base, id: 'w2', recordClass: 'work' },
      { ...base, id: 's1', recordClass: 'school', taxClaimable: true },
      { ...base, id: 's2', recordClass: 'school', taxClaimable: false },
      { ...base, id: 's3', recordClass: 'school', taxClaimable: true, purchaseDate: '2027-01-01' },
    ];
    assert.deepEqual(showRecords(recordAssets(marked, 'work'), 'claimable').map((item) => item.id), ['w1']);
    assert.deepEqual(showRecords(recordAssets(marked, 'school'), 'claimable').map((item) => item.id), ['s3', 's1']);
    assert.deepEqual(showRecords(recordAssets(marked, 'school'), 'all').map((item) => item.id), ['s3', 's1', 's2']);
  });

  it('adds up what the owner recorded and counts receipts, without calculating anything else', () => {
    const summary = summariseRecords(
      [
        { id: 'a', purchasePrice: 1099.95, gstPaid: 99.99 },
        { id: 'b', purchasePrice: 500.1, gstPaid: undefined },
        { id: 'c', purchasePrice: 0.05, gstPaid: 0.01 },
      ],
      new Set(['a', 'c'])
    );
    assert.deepEqual(summary, { count: 3, totalSpend: 1600.1, gstRecorded: 100, gstEntered: 2, withReceipt: 2 });
  });

  it('handles an empty list', () => {
    assert.deepEqual(summariseRecords([], new Set()), { count: 0, totalSpend: 0, gstRecorded: 0, gstEntered: 0, withReceipt: 0 });
  });
});

describe('luxury & vault', () => {
  it('includes collectibles and luxury categories, whatever else they are', () => {
    assert.ok(isLuxuryAsset({ category: 'tech', recordClass: 'collectible' }));
    assert.ok(isLuxuryAsset({ category: 'watches' }));
    assert.ok(isLuxuryAsset({ category: 'bags', recordClass: 'work' }));
    assert.ok(isLuxuryAsset({ category: 'collectibles' }), 'Art & Collectibles belongs in the vault by category');
    assert.ok(!isLuxuryAsset({ category: 'tech', recordClass: 'work' }));
    assert.ok(!isLuxuryAsset({ category: 'appliances' }));
  });

  it('lists the most valuable first', () => {
    const items = [
      { ...base, id: 'a', category: 'watches' as const, purchasePrice: 5000 },
      { ...base, id: 'b', category: 'bags' as const, purchasePrice: 9000 },
      { ...base, id: 'c', category: 'tech' as const, purchasePrice: 100 },
    ];
    assert.deepEqual(luxuryAssets(items).map((item) => item.id), ['b', 'a']);
  });

  it('reads provenance from the serial, receipts and warranty cards on file', () => {
    const documents = [
      { assetId: 'a', kind: 'receipt' as const },
      { assetId: 'a', kind: 'warranty' as const },
      { assetId: 'b', kind: 'manual' as const },
    ];
    assert.deepEqual(provenanceOf({ id: 'a', serialNumber: 'X1' }, documents), { serial: true, receipt: true, certificate: true });
    assert.deepEqual(provenanceOf({ id: 'b', serialNumber: '  ', receiptUrl: 'file:///r.jpg' }, documents), {
      serial: false,
      receipt: true,
      certificate: false,
    });
  });

  it('summarises provenance across the vault', () => {
    const summary = summariseLuxury(
      [
        { id: 'a', purchasePrice: 5000, serialNumber: 'X1' },
        { id: 'b', purchasePrice: 9000.5 },
      ],
      [{ assetId: 'a', kind: 'receipt' }, { assetId: 'a', kind: 'warranty' }]
    );
    assert.deepEqual(summary, { count: 2, totalValue: 14000.5, serialsRecorded: 1, withReceipt: 1, withCertificate: 1, fullyDocumented: 1 });
  });

  it('lists only what is missing, and expects a certificate only where one is normal', () => {
    const none = { serial: false, receipt: false, certificate: false };
    assert.deepEqual(provenanceGaps({ category: 'watches' }, none), ['No serial', 'No receipt', 'No certificate']);
    assert.deepEqual(provenanceGaps({ category: 'furniture' }, none), ['No serial', 'No receipt']);
    assert.deepEqual(provenanceGaps({ category: 'watches' }, { serial: true, receipt: true, certificate: true }), []);
  });

  it('counts a piece as fully documented when nothing expected is missing', () => {
    const summary = summariseLuxury(
      [{ id: 'a', purchasePrice: 1, serialNumber: 'S', receiptUrl: 'r', category: 'furniture' }, { id: 'b', purchasePrice: 1, serialNumber: 'S', receiptUrl: 'r', category: 'watches' }],
      []
    );
    assert.equal(summary.fullyDocumented, 1);
  });
});
