import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { buildSampleItems } from '@/domain/assets/sampleItems';
import { makeAsset } from '@/test/factories';
import type { Asset } from '@/types/asset';

import { isSamplePreview, portfolioForHome, SAMPLE_PREVIEW_BASIS } from './samplePreview';

function samples(): Asset[] {
  return buildSampleItems('2026-12-15', 'AUD').map((item) =>
    makeAsset({
      id: item.id,
      name: item.input.name,
      category: item.input.category,
      purchasePrice: item.input.purchasePrice,
      currency: 'AUD',
      photoUrl: item.input.photoUrl,
    }),
  );
}

describe('sample preview on the home total', () => {
  it('adds the sample purchase costs and draws a chart while the vault is empty', () => {
    const items = samples();
    const { stats, preview } = portfolioForHome(items, 'all');
    assert.equal(preview, true);
    assert.equal(SAMPLE_PREVIEW_BASIS, 'Sample preview · Based on sample purchase cost');
    assert.equal(stats.totalValue, 649 + 1199 + 349 + 229);
    assert.equal(stats.totalValue, 2426);
    assert.ok(stats.breakdown.length >= 2);
    assert.equal(isSamplePreview(items), true);
  });

  it('leaves the samples out as soon as one real item is saved', () => {
    const items = [...samples(), makeAsset({ id: 'mine', purchasePrice: 80 })];
    const { stats, preview } = portfolioForHome(items, 'all');
    assert.equal(preview, false);
    assert.equal(stats.totalValue, 80);
    assert.equal(isSamplePreview([]), false);
  });

  it('follows a category, and the Sold archive does not change the preview total', () => {
    const items = samples();
    assert.equal(portfolioForHome(items, 'appliances').stats.totalValue, 649);
    assert.equal(portfolioForHome(items, 'sold').stats.totalValue, 2426);
    assert.equal(portfolioForHome(items, 'watches').stats.totalValue, 0);
  });
});
