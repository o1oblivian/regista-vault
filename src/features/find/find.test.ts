import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { findAssets, singleConfidentMatch } from '@/features/find/findAssets';
import { makeAsset } from '@/test/factories';

const drill = makeAsset({ id: 'd', name: 'Hammer drill', brand: 'Makita', modelNumber: 'HR2470', serialNumber: 'SN-4471 22', location: 'Ute' });
const saw = makeAsset({ id: 's', name: 'Circular saw', brand: 'Makita', modelNumber: 'HS7601', serialNumber: 'AB99887', location: 'Workshop' });
const assets = [drill, saw];

describe('findAssets', () => {
  it('matches a serial ignoring case, spaces and dashes', () => {
    const [first] = findAssets(assets, 'sn447122');
    assert.equal(first?.asset.id, 'd');
    assert.equal(first?.reason, 'serial');
  });

  it('finds a serial inside a longer QR payload', () => {
    const [first] = findAssets(assets, 'https://example.com/asset?sn=AB99887&x=1');
    assert.equal(first?.asset.id, 's');
    assert.equal(first?.reason, 'serial-in-code');
  });

  it('ranks serial above model above partial above text', () => {
    const results = findAssets(assets, 'makita');
    assert.deepEqual(results.map((r) => r.reason), ['text', 'text']);
    assert.equal(findAssets(assets, 'HR2470')[0]?.reason, 'model');
    assert.equal(findAssets(assets, '4471')[0]?.reason, 'partial');
  });

  it('returns nothing for an empty or symbol-only query', () => {
    assert.deepEqual(findAssets(assets, '   '), []);
    assert.deepEqual(findAssets(assets, '---'), []);
  });

  it('does not match a tiny serial against a long payload', () => {
    const tiny = makeAsset({ id: 't', serialNumber: '1' });
    assert.deepEqual(findAssets([tiny], 'https://example.com/1234'), []);
  });
});

describe('findAssets by product barcode', () => {
  const kettle = makeAsset({ id: 'k', name: 'Kettle', modelNumber: 'KT100', serialNumber: 'SER-1', specs: { Barcode: '036000291452' } });
  const toaster = makeAsset({ id: 't', name: 'Toaster', modelNumber: 'TS200', serialNumber: 'SER-2', specs: { Barcode: '4006381333931' } });
  const owned = [kettle, toaster];

  it('finds an item that was filed from a scan of the same barcode', () => {
    const [first] = findAssets(owned, '036000291452');
    assert.equal(first?.asset.id, 'k');
    assert.equal(first?.reason, 'barcode');
  });

  it('treats a UPC-A and its EAN-13 form as the same product', () => {
    assert.equal(findAssets(owned, '0036000291452')[0]?.asset.id, 'k');
    assert.equal(findAssets([toaster], '04006381333931')[0]?.asset.id, 't');
  });

  it('ranks a serial above a barcode above a model', () => {
    const both = makeAsset({ id: 'b', modelNumber: '036000291452', specs: { Barcode: '036000291452' } });
    const serialled = makeAsset({ id: 's', serialNumber: '036000291452' });
    const results = findAssets([both, serialled], '036000291452');
    assert.deepEqual(results.map((result) => result.reason), ['serial', 'barcode']);
  });

  it('counts a barcode match as confident, and only when there is exactly one', () => {
    assert.equal(singleConfidentMatch(findAssets(owned, '036000291452'))?.id, 'k');
    const second = makeAsset({ id: 'k2', specs: { Barcode: '036000291452' } });
    assert.equal(singleConfidentMatch(findAssets([kettle, second], '036000291452')), null);
  });

  it('ignores anything that is not a barcode number, and an item with no stored barcode', () => {
    assert.deepEqual(findAssets([makeAsset({ id: 'n', name: 'Lamp' })], '036000291452'), []);
    assert.deepEqual(findAssets(owned, '999999999999'), []);
  });
});

describe('singleConfidentMatch', () => {
  it('opens straight to one clear match', () => {
    assert.equal(singleConfidentMatch(findAssets(assets, 'AB99887'))?.id, 's');
  });

  it('does not guess when a scan is ambiguous or weak', () => {
    const twin = makeAsset({ id: 'twin', serialNumber: 'AB99887' });
    assert.equal(singleConfidentMatch(findAssets([saw, twin], 'AB99887')), null);
    assert.equal(singleConfidentMatch(findAssets(assets, 'makita')), null);
  });
});
