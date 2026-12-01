import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { ASSET_CATEGORIES } from '@/types/asset';

import { countByCategory } from './categoryCounts';

describe('countByCategory', () => {
  it('counts each category and reports the empty ones as zero', () => {
    const counts = countByCategory([{ category: 'watches' }, { category: 'watches' }, { category: 'footwear' }]);
    assert.equal(counts.watches, 2);
    assert.equal(counts.footwear, 1);
    assert.equal(counts.furniture, 0);
    assert.equal(Object.keys(counts).length, ASSET_CATEGORIES.length);
  });
});
