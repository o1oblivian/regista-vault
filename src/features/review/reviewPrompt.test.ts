import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { REVIEW_ITEM_THRESHOLD, countItemsWithProof, shouldAskForReview } from './reviewPrompt';

describe('shouldAskForReview', () => {
  it('asks after the first successful export', () => {
    assert.equal(shouldAskForReview({ alreadyAsked: false, moment: 'export' }), true);
  });

  it('asks once the third item with a receipt is saved, and not before', () => {
    assert.equal(REVIEW_ITEM_THRESHOLD, 3);
    assert.equal(shouldAskForReview({ alreadyAsked: false, moment: 'item', itemsWithProof: 2 }), false);
    assert.equal(shouldAskForReview({ alreadyAsked: false, moment: 'item', itemsWithProof: 3 }), true);
    assert.equal(shouldAskForReview({ alreadyAsked: false, moment: 'item', itemsWithProof: 9 }), true);
    assert.equal(shouldAskForReview({ alreadyAsked: false, moment: 'item' }), false);
  });

  it('never asks a second time, whatever the moment', () => {
    assert.equal(shouldAskForReview({ alreadyAsked: true, moment: 'export' }), false);
    assert.equal(shouldAskForReview({ alreadyAsked: true, moment: 'item', itemsWithProof: 10 }), false);
  });
});

describe('countItemsWithProof', () => {
  it('counts the owner\'s items that have a receipt, and ignores samples', () => {
    assert.equal(
      countItemsWithProof([
        { id: 'a', receiptUrl: 'file:///r1.jpg' },
        { id: 'b', receiptUrl: undefined },
        { id: 'c', receiptUrl: '' },
        { id: 'd', receiptUrl: 'file:///r4.jpg' },
        { id: 'seed-sample-tv', receiptUrl: 'file:///r5.jpg' },
      ]),
      2
    );
  });
});
