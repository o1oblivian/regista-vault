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
