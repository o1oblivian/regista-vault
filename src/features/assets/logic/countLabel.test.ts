import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { itemCountLabel, SAMPLE_PREVIEW_COUNT } from './countLabel';

describe('item count label', () => {
  it('counts the owner’s items', () => {
    assert.equal(itemCountLabel(0), '0 items');
    assert.equal(itemCountLabel(1), '1 item');
    assert.equal(itemCountLabel(6), '6 items');
  });

  it('names a sample preview without calling the samples items', () => {
    assert.equal(SAMPLE_PREVIEW_COUNT, 'Preview');
  });
});
