import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { makeAsset } from '@/test/factories';

import { shouldAskAccessory } from './accessoryPrompt';

const laptop = makeAsset({
  id: 'laptop',
  purchasePrice: 1800,
  originalPrice: 1800,
  store: 'JB Hi-Fi',
});

describe('shouldAskAccessory', () => {
  it('asks only when the price and the store are known', () => {
    assert.equal(shouldAskAccessory({ asset: laptop, alreadyAsked: false, accountOfferPending: false }), true);
    assert.equal(
      shouldAskAccessory({ asset: { ...laptop, store: '  ' }, alreadyAsked: false, accountOfferPending: false }),
      false
    );
    assert.equal(
      shouldAskAccessory({
        asset: { ...laptop, purchasePrice: 0, originalPrice: 0 },
        alreadyAsked: false,
        accountOfferPending: false,
      }),
      false
    );
  });

  it('stays off after an answer, while the account sheet is due, for a sample, and for an accessory', () => {
    assert.equal(shouldAskAccessory({ asset: laptop, alreadyAsked: true, accountOfferPending: false }), false);
    assert.equal(shouldAskAccessory({ asset: laptop, alreadyAsked: false, accountOfferPending: true }), false);
    assert.equal(shouldAskAccessory({ asset: laptop, alreadyAsked: undefined, accountOfferPending: false }), false);
    assert.equal(
      shouldAskAccessory({ asset: { ...laptop, id: 'seed-1' }, alreadyAsked: false, accountOfferPending: false }),
      false
    );
    assert.equal(
      shouldAskAccessory({ asset: { ...laptop, category: 'accessories' }, alreadyAsked: false, accountOfferPending: false }),
      false
    );
  });
});
