import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { mapCollectionScroll, tilePairs, tileRowHeight } from './collectionScroll';

const asset = (id: string) => ({ id }) as never;

describe('collection scroll across list and tiles', () => {
  const shared = { headerHeight: 200, listRowHeight: 50, tileRowHeight: 200 };

  it('keeps an offset that is still on the header', () => {
    assert.equal(mapCollectionScroll({ ...shared, offset: 80, from: 'list', to: 'tiles' }), 80);
    assert.equal(mapCollectionScroll({ ...shared, offset: 200, from: 'tiles', to: 'list' }), 200);
  });

  it('maps list rows onto tile rows and back', () => {
    const atTwoRows = mapCollectionScroll({ ...shared, offset: 300, from: 'list', to: 'tiles' });
    assert.equal(atTwoRows, 400);
    assert.equal(mapCollectionScroll({ ...shared, offset: atTwoRows, from: 'tiles', to: 'list' }), 300);
  });

  it('scales a partial row instead of jumping to the top', () => {
    assert.equal(mapCollectionScroll({ ...shared, offset: 250, from: 'list', to: 'tiles' }), 300);
    assert.equal(mapCollectionScroll({ ...shared, offset: 0, from: 'list', to: 'tiles' }), 0);
  });

  it('builds tile rows of two and leaves the last item on its own', () => {
    const pairs = tilePairs([asset('a'), asset('b'), asset('c')]);
    assert.deepEqual(
      pairs.map((pair) => pair.assets.map((item) => item.id)),
      [['a', 'b'], ['c']]
    );
    assert.equal(tileRowHeight(100), Math.round(82) + 72);
  });
});
