import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { makeAsset } from '@/test/factories';
import type { VaultDocument } from '@/types/asset';

import { filterDocuments } from './vaultSearch';

const laptop = makeAsset({
  id: 'laptop',
  name: 'Work laptop',
  brand: 'Dell',
  modelNumber: 'XPS-13',
  serialNumber: 'SN-1001',
  category: 'tech',
  store: 'JB Hi-Fi',
  purchaseDate: '2026-03-04',
});

const receipt: VaultDocument = {
  id: 'd1',
  assetId: 'laptop',
  assetName: 'Work laptop',
  kind: 'receipt',
  title: 'Tax invoice',
  fileUri: 'file://receipt.jpg',
  createdAt: new Date(2026, 2, 5).getTime(),
};

const loose: VaultDocument = {
  id: 'd2',
  kind: 'manual',
  title: 'Camera guide',
  fileUri: 'file://manual.pdf',
  createdAt: new Date(2026, 0, 2).getTime(),
};

const assets = new Map([[laptop.id, laptop]]);

describe('filterDocuments', () => {
  it('keeps every document when the search is empty', () => {
    assert.equal(filterDocuments([receipt, loose], assets, '  ').length, 2);
  });

  it('matches the title, store, serial, model, category and purchase date', () => {
    assert.deepEqual(
      filterDocuments([receipt, loose], assets, 'invoice').map((document) => document.id),
      ['d1']
    );
    assert.deepEqual(
      filterDocuments([receipt, loose], assets, 'jb hifi').map((document) => document.id),
      ['d1']
    );
    assert.deepEqual(
      filterDocuments([receipt, loose], assets, 'SN1001').map((document) => document.id),
      ['d1']
    );
    assert.deepEqual(
      filterDocuments([receipt, loose], assets, 'xps computing').map((document) => document.id),
      ['d1']
    );
    assert.deepEqual(
      filterDocuments([receipt, loose], assets, '2026-03-04').map((document) => document.id),
      ['d1']
    );
  });

  it('does not search receipt file contents, and returns nothing when nothing stored matches', () => {
    assert.deepEqual(filterDocuments([receipt, loose], assets, 'gst included'), []);
    assert.deepEqual(
      filterDocuments([receipt, loose], assets, 'camera').map((document) => document.id),
      ['d2']
    );
  });

  it('requires every word of a date query, so 13 dec does not match 12 Dec', () => {
    const twelfth: VaultDocument = {
      id: 'd12',
      assetId: 'laptop',
      assetName: 'Work laptop',
      kind: 'receipt',
      title: 'Tax invoice',
      fileUri: 'file://receipt-12.jpg',
      createdAt: new Date(2026, 11, 12).getTime(),
    };
    const thirteenth: VaultDocument = {
      id: 'd13',
      kind: 'receipt',
      title: 'December invoice',
      fileUri: 'file://receipt-13.jpg',
      createdAt: new Date(2026, 11, 13).getTime(),
    };
    const decemberLaptop = makeAsset({
      ...laptop,
      purchaseDate: '2026-12-13',
    });
    const decemberAssets = new Map([[decemberLaptop.id, decemberLaptop]]);

    assert.deepEqual(
      filterDocuments([twelfth, thirteenth], decemberAssets, '13 dec').map((document) => document.id),
      ['d13']
    );
    assert.deepEqual(
      filterDocuments([twelfth, thirteenth], decemberAssets, '12 dec').map((document) => document.id),
      ['d12']
    );
    assert.deepEqual(filterDocuments([twelfth], decemberAssets, '13 dec'), []);
    assert.deepEqual(
      filterDocuments([twelfth], decemberAssets, '13').map((document) => document.id),
      ['d12']
    );
  });
});
