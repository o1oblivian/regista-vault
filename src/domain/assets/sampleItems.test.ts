import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { daysBetweenIso } from '@/lib/dates';

import { SAMPLE_ID_PREFIX, buildSampleItems, isSampleId } from './sampleItems';

const TODAY = '2026-12-13';

describe('sample items', () => {
  it('tells samples from real items by id', () => {
    assert.equal(isSampleId(`${SAMPLE_ID_PREFIX}coffee`), true);
    assert.equal(isSampleId('seed-rolex-submariner'), true);
    assert.equal(isSampleId('demo-tech-1'), true);
    assert.equal(isSampleId('asset_1700000000_abc'), false);
    assert.equal(isSampleId('my-seed-pod'), false);
  });

  it('builds four personal, text-only items with unique sample ids', () => {
    const items = buildSampleItems(TODAY, 'AUD');
    assert.equal(items.length, 4);
    assert.equal(new Set(items.map((item) => item.id)).size, 4);
    for (const { id, input } of items) {
      assert.equal(isSampleId(id), true);
      assert.ok(id.startsWith(SAMPLE_ID_PREFIX));
      assert.equal(input.recordClass, 'personal');
      assert.equal(input.currency, 'AUD');
      assert.equal(input.photoUrl, '');
      assert.equal(input.receiptUrl, undefined);
      assert.equal(input.taxClaimable, undefined);
      assert.match(input.name, /^Sample /);
    }
  });

  it('counts every date back from today, so the warranty states are always on show', () => {
    const items = buildSampleItems(TODAY, 'USD');
    const left = (slug: string) => {
      const item = items.find((candidate) => candidate.id === `${SAMPLE_ID_PREFIX}${slug}`);
      assert.ok(item);
      assert.ok(item.input.purchaseDate < TODAY);
      return daysBetweenIso(TODAY, item.input.warrantyEndDate);
    };
    assert.ok(left('coffee') > 365, 'plenty of cover left');
    const tv = left('tv');
    assert.ok(tv > 0 && tv < 90, `a warranty about to end, got ${tv}`);
    assert.ok(left('headphones') < 0, 'a lapsed warranty');
    assert.ok(left('drill') > 365, 'a long warranty');
  });

  it('gives the same dates for the same day and moves them with the day', () => {
    assert.deepEqual(buildSampleItems(TODAY, 'AUD'), buildSampleItems(TODAY, 'AUD'));
    const later = buildSampleItems('2027-01-13', 'AUD');
    assert.notEqual(later[0]?.input.purchaseDate, buildSampleItems(TODAY, 'AUD')[0]?.input.purchaseDate);
  });
});
