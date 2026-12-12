import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { makeAsset } from '@/test/factories';

import { computePortfolioStats, filterAssets, warrantyTermDays } from './assetSelectors';
import { computeCategoryBreakdown } from './categoryBreakdown';
import { computeCollectionGrowth, computeProofCoverage, findNextWarrantyExpiry, growthDrawsALine, spendByYear } from './portfolioInsights';

describe('computeCategoryBreakdown', () => {
  it('is empty when there is no value', () => {
    assert.deepEqual(computeCategoryBreakdown([]), []);
    assert.deepEqual(computeCategoryBreakdown([makeAsset({ purchasePrice: 0 })]), []);
  });

  it('always adds up to exactly 100 percent, even when shares do not divide evenly', () => {
    const slices = computeCategoryBreakdown([
      makeAsset({ category: 'watches', purchasePrice: 100 }),
      makeAsset({ category: 'bags', purchasePrice: 100 }),
      makeAsset({ category: 'machinery', purchasePrice: 100 }),
    ]);
    assert.equal(
      slices.reduce((sum, slice) => sum + slice.percent, 0),
      100
    );
    assert.deepEqual(slices.map((slice) => slice.percent).sort(), [33, 33, 34]);
  });

  it('counts the items behind each category', () => {
    const slices = computeCategoryBreakdown([
      makeAsset({ category: 'watches', purchasePrice: 400 }),
      makeAsset({ category: 'watches', purchasePrice: 500 }),
      makeAsset({ category: 'bags', purchasePrice: 100 }),
    ]);
    assert.deepEqual(
      slices.map((slice) => [slice.category, slice.count, slice.value]),
      [
        ['watches', 2, 900],
        ['bags', 1, 100],
      ]
    );
  });

  it('orders largest first and leaves out empty categories', () => {
    const slices = computeCategoryBreakdown([
      makeAsset({ category: 'bags', purchasePrice: 100 }),
      makeAsset({ category: 'watches', purchasePrice: 900 }),
    ]);
    assert.deepEqual(
      slices.map((slice) => slice.category),
      ['watches', 'bags']
    );
  });
});

describe('computeCollectionGrowth', () => {
  it('accumulates spend in date order regardless of input order', () => {
    const growth = computeCollectionGrowth([
      makeAsset({ purchaseDate: '2026-03-01', purchasePrice: 300 }),
      makeAsset({ purchaseDate: '2026-01-01', purchasePrice: 100 }),
      makeAsset({ purchaseDate: '2026-02-01', purchasePrice: 200 }),
    ]);
    assert.deepEqual(growth, [
      { date: '2026-01-01', total: 100 },
      { date: '2026-02-01', total: 300 },
      { date: '2026-03-01', total: 600 },
    ]);
  });

  it('collapses same-day purchases into one point', () => {
    const growth = computeCollectionGrowth([
      makeAsset({ purchaseDate: '2026-01-01', purchasePrice: 100 }),
      makeAsset({ purchaseDate: '2026-01-01', purchasePrice: 50 }),
    ]);
    assert.deepEqual(growth, [{ date: '2026-01-01', total: 150 }]);
  });

  it('is empty for an empty collection', () => {
    assert.deepEqual(computeCollectionGrowth([]), []);
  });

  it('draws a line only when a purchase sits in the middle of the span', () => {
    const spread = computeCollectionGrowth([
      makeAsset({ purchaseDate: '2026-01-01', purchasePrice: 100 }),
      makeAsset({ purchaseDate: '2026-06-01', purchasePrice: 100 }),
      makeAsset({ purchaseDate: '2026-12-01', purchasePrice: 100 }),
    ]);
    const piledAtTheEnd = computeCollectionGrowth([
      makeAsset({ purchaseDate: '2025-09-18', purchasePrice: 1299 }),
      makeAsset({ purchaseDate: '2026-12-08', purchasePrice: 1699 }),
      makeAsset({ purchaseDate: '2026-12-09', purchasePrice: 120 }),
      makeAsset({ purchaseDate: '2026-12-12', purchasePrice: 328 }),
    ]);
    assert.equal(growthDrawsALine(spread), true);
    assert.equal(growthDrawsALine(piledAtTheEnd), false);
    assert.equal(growthDrawsALine(spread.slice(0, 2)), false);
  });

  it('splits the running total into what was paid each year', () => {
    const growth = computeCollectionGrowth([
      makeAsset({ purchaseDate: '2025-09-18', purchasePrice: 1299 }),
      makeAsset({ purchaseDate: '2026-12-08', purchasePrice: 1699 }),
      makeAsset({ purchaseDate: '2026-12-12', purchasePrice: 328 }),
    ]);
    assert.deepEqual(spendByYear(growth), [
      { year: '2025', total: 1299 },
      { year: '2026', total: 2027 },
    ]);
  });
});

describe('computeProofCoverage', () => {
  it('reports 0 percent, not NaN, for an empty collection', () => {
    assert.deepEqual(computeProofCoverage([]), { verified: 0, total: 0, percent: 0 });
  });

  it('rounds the verified share', () => {
    const coverage = computeProofCoverage([
      makeAsset({ status: 'verified' }),
      makeAsset({ status: 'partial' }),
      makeAsset({ status: 'unverified' }),
    ]);
    assert.deepEqual(coverage, { verified: 1, total: 3, percent: 33 });
  });
});

describe('findNextWarrantyExpiry', () => {
  const today = '2026-06-01';

  it('picks the soonest warranty that is still running', () => {
    const next = findNextWarrantyExpiry(
      [
        makeAsset({ name: 'Far', warrantyEndDate: '2028-01-01' }),
        makeAsset({ name: 'Soon', warrantyEndDate: '2026-06-11' }),
        makeAsset({ name: 'Gone', warrantyEndDate: '2026-01-01' }),
      ],
      today
    );
    assert.deepEqual(next, { assetName: 'Soon', date: '2026-06-11', daysRemaining: 10 });
  });

  it('counts a warranty ending today as still running', () => {
    const next = findNextWarrantyExpiry([makeAsset({ name: 'Edge', warrantyEndDate: today })], today);
    assert.equal(next?.daysRemaining, 0);
  });

  it('is null when every warranty has ended', () => {
    assert.equal(findNextWarrantyExpiry([makeAsset({ warrantyEndDate: '2025-01-01' })], today), null);
  });
});

describe('filterAssets', () => {
  const watch = makeAsset({ name: 'Submariner', brand: 'Rolex', category: 'watches', serialNumber: 'AB12' });
  const laptop = makeAsset({ name: 'MacBook', secondName: 'Work laptop', brand: 'Apple', category: 'tech', location: 'Home Office' });
  const assets = [watch, laptop];

  it('filters by category', () => {
    assert.deepEqual(filterAssets(assets, 'watches', ''), [watch]);
    assert.deepEqual(filterAssets(assets, 'all', ''), assets);
  });

  it('matches name, second name, brand, serial and location case-insensitively', () => {
    assert.deepEqual(filterAssets(assets, 'all', 'rolex'), [watch]);
    assert.deepEqual(filterAssets(assets, 'all', 'ab12'), [watch]);
    assert.deepEqual(filterAssets(assets, 'all', 'HOME'), [laptop]);
    assert.deepEqual(filterAssets(assets, 'all', 'work laptop'), [laptop]);
  });

  it('combines category and query, and ignores surrounding whitespace', () => {
    assert.deepEqual(filterAssets(assets, 'tech', '  mac  '), [laptop]);
    assert.deepEqual(filterAssets(assets, 'watches', 'mac'), []);
  });

  it('keeps a sold item out of the owned list and under Sold', () => {
    const sold = makeAsset({ name: 'Sold watch', listingStatus: 'sold', purchasePrice: 9000 });
    assert.deepEqual(filterAssets([watch, sold], 'all', ''), [watch]);
    assert.deepEqual(filterAssets([watch, sold], 'sold', ''), [sold]);
    assert.deepEqual(filterAssets([watch, sold], 'sold', 'sold watch'), [sold]);
    assert.deepEqual(filterAssets([watch, sold], 'watches', ''), [watch]);
    assert.equal(computePortfolioStats([watch, laptop, sold]).totalValue, watch.purchasePrice + laptop.purchasePrice);
    assert.equal(computePortfolioStats([watch, laptop, sold]).assetCount, 2);
  });
});

describe('computePortfolioStats', () => {
  it('assembles totals and insights deterministically for a given day', () => {
    const stats = computePortfolioStats(
      [
        makeAsset({ purchasePrice: 1000, status: 'verified', warrantyEndDate: '2026-07-01' }),
        makeAsset({ purchasePrice: 500, status: 'unverified', warrantyEndDate: '2030-01-01' }),
      ],
      '2026-06-01'
    );
    assert.equal(stats.assetCount, 2);
    assert.equal(stats.totalValue, 1500);
    assert.equal(stats.proofCoverage.percent, 50);
    assert.equal(stats.nextExpiry?.daysRemaining, 30);
  });
});

describe('warrantyTermDays', () => {
  it('is the span of the warranty, never below one day', () => {
    assert.equal(warrantyTermDays({ purchaseDate: '2026-01-01', warrantyEndDate: '2027-01-01' }), 365);
    assert.equal(warrantyTermDays({ purchaseDate: '2026-01-01', warrantyEndDate: '2026-01-01' }), 1);
  });
});
