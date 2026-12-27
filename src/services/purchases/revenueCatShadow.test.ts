import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import {
  clearRevenueCatShadow,
  getRevenueCatShadow,
  publishRevenueCatTier,
  readRevenueCatTier,
} from './revenueCatShadow';

afterEach(() => clearRevenueCatShadow());

describe('RevenueCat entitlement shadow', () => {
  it('reads the latest tier for one account before the local plan write', () => {
    assert.equal(readRevenueCatTier('user-a'), undefined);
    publishRevenueCatTier('user-a', 'RESIDENTIAL_DUO');
    assert.equal(getRevenueCatShadow()?.tierId, 'RESIDENTIAL_DUO');
    assert.equal(readRevenueCatTier('user-a'), 'RESIDENTIAL_DUO');
    assert.equal(readRevenueCatTier('user-b'), undefined);
    publishRevenueCatTier('user-a', null);
    assert.equal(readRevenueCatTier('user-a'), null);
    clearRevenueCatShadow();
    assert.equal(getRevenueCatShadow(), null);
    assert.equal(readRevenueCatTier('user-a'), undefined);
  });

  it('ignores empty user ids', () => {
    publishRevenueCatTier('', 'RESIDENTIAL_SINGLE');
    assert.equal(getRevenueCatShadow(), null);
  });
});
