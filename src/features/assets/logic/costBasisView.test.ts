import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { makeAsset } from '@/test/factories';

import { bandsByYear, costBasisYears, inCategory, inCostBasisYear } from './costBasisView';

describe('cost basis years', () => {
  const laptop = makeAsset({ category: 'tech', purchaseDate: '2025-09-18', purchasePrice: 1299 });
  const shoes = makeAsset({ category: 'footwear', purchaseDate: '2026-12-12', purchasePrice: 190 });
  const top = makeAsset({ category: 'footwear', purchaseDate: '2026-12-08', purchasePrice: 1699 });

  it('lists the years that have a purchase, newest first', () => {
    assert.deepEqual(costBasisYears([laptop, shoes, top]), ['2026', '2025']);
    assert.deepEqual(costBasisYears([]), []);
  });

  it('keeps a chosen year, and all years when asked', () => {
    assert.deepEqual(inCostBasisYear([laptop, shoes], '2025'), [laptop]);
    assert.deepEqual(inCostBasisYear([laptop, shoes], 'all'), [laptop, shoes]);
  });

  it('keeps one category inside the year already chosen', () => {
    const year = inCostBasisYear([laptop, shoes, top], '2026');
    assert.deepEqual(inCategory(year, 'footwear'), [shoes, top]);
    assert.deepEqual(inCategory(year, 'tech'), []);
  });

  it('groups a mixed list by year and keeps the order inside the year', () => {
    const bands = bandsByYear([top, shoes, laptop]);
    assert.deepEqual(
      bands.map((band) => [band.year, band.count, band.total, band.assets.map((asset) => asset.id)]),
      [
        ['2026', 2, 1889, [top.id, shoes.id]],
        ['2025', 1, 1299, [laptop.id]],
      ]
    );
  });

  it('keeps a decimal year total free of floating-point drift', () => {
    const a = makeAsset({ purchaseDate: '2026-01-01', purchasePrice: 0.1 });
    const b = makeAsset({ purchaseDate: '2026-02-01', purchasePrice: 0.2 });
    assert.equal(bandsByYear([a, b])[0]?.total, 0.3);
  });
});
