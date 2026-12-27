import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  isPaidTier,
  planLocalTierSync,
  resolveBridgedEntitlement,
  strongestTierId,
  tierRank,
} from './entitlementBridge';

describe('non-destructive RevenueCat entitlement bridge', () => {
  it('unions legacy/manual/household grants with RevenueCat and preserves an active Residential Duo', () => {
    assert.equal(
      resolveBridgedEntitlement({
        legacyTierId: 'RESIDENTIAL_DUO',
        revenueCatTierId: null,
        revenueCatAvailable: true,
        revenueCatOnly: false,
      }),
      'RESIDENTIAL_DUO'
    );
    assert.equal(
      resolveBridgedEntitlement({
        legacyTierId: null,
        revenueCatTierId: 'RESIDENTIAL_DUO',
        revenueCatAvailable: true,
        revenueCatOnly: false,
      }),
      'RESIDENTIAL_DUO'
    );
    assert.equal(
      resolveBridgedEntitlement({
        legacyTierId: 'RESIDENTIAL_SINGLE',
        revenueCatTierId: 'INDUSTRIAL_FLEET',
        revenueCatAvailable: true,
        revenueCatOnly: false,
      }),
      'INDUSTRIAL_FLEET'
    );
  });

  it('keeps a stronger legacy grant rather than downgrading it to a lower store tier', () => {
    assert.equal(
      resolveBridgedEntitlement({
        legacyTierId: 'RESIDENTIAL_DUO',
        revenueCatTierId: 'RESIDENTIAL_SINGLE',
        revenueCatAvailable: true,
        revenueCatOnly: false,
      }),
      'RESIDENTIAL_DUO'
    );
  });

  it('waits while either entitlement source is loading, and falls back to legacy when RC is unavailable', () => {
    assert.equal(
      resolveBridgedEntitlement({
        legacyTierId: null,
        revenueCatTierId: undefined,
        revenueCatAvailable: true,
        revenueCatOnly: false,
      }),
      undefined
    );
    assert.equal(
      resolveBridgedEntitlement({
        legacyTierId: undefined,
        revenueCatTierId: null,
        revenueCatAvailable: true,
        revenueCatOnly: false,
      }),
      undefined
    );
    assert.equal(
      resolveBridgedEntitlement({
        legacyTierId: 'RESIDENTIAL_DUO',
        revenueCatTierId: undefined,
        revenueCatAvailable: false,
        revenueCatOnly: true,
      }),
      'RESIDENTIAL_DUO'
    );
  });

  it('supports the RevenueCat-only rollback flag without affecting the default union', () => {
    assert.equal(
      resolveBridgedEntitlement({
        legacyTierId: 'RESIDENTIAL_DUO',
        revenueCatTierId: null,
        revenueCatAvailable: true,
        revenueCatOnly: true,
      }),
      null
    );
    assert.equal(
      resolveBridgedEntitlement({
        legacyTierId: null,
        revenueCatTierId: 'RESIDENTIAL_DUO',
        revenueCatAvailable: true,
        revenueCatOnly: true,
      }),
      'RESIDENTIAL_DUO'
    );
  });

  it('never deactivates or downgrades legacy local grants unless the RevenueCat-only flag is enabled', () => {
    assert.deepEqual(
      planLocalTierSync({ currentTierId: 'RESIDENTIAL_DUO', revenueCatTierId: null, revenueCatOnly: false }),
      { keepCurrent: true, tierId: 'RESIDENTIAL_DUO' }
    );
    assert.deepEqual(
      planLocalTierSync({ currentTierId: 'RESIDENTIAL_DUO', revenueCatTierId: 'RESIDENTIAL_SINGLE', revenueCatOnly: false }),
      { keepCurrent: true, tierId: 'RESIDENTIAL_DUO' }
    );
    assert.deepEqual(
      planLocalTierSync({ currentTierId: 'RESIDENTIAL_SINGLE', revenueCatTierId: 'RESIDENTIAL_DUO', revenueCatOnly: false }),
      { keepCurrent: false, tierId: 'RESIDENTIAL_DUO' }
    );
    assert.deepEqual(
      planLocalTierSync({ currentTierId: 'RESIDENTIAL_DUO', revenueCatTierId: null, revenueCatOnly: true }),
      { keepCurrent: false, tierId: null }
    );
  });

  it('ranks paid tiers and rejects empty ids', () => {
    assert.equal(strongestTierId([null, 'RESIDENTIAL_SINGLE', 'INDUSTRIAL_SOLO', undefined]), 'INDUSTRIAL_SOLO');
    assert.equal(strongestTierId([null, undefined]), null);
    assert.equal(tierRank('INDUSTRIAL_FLEET') > tierRank('RESIDENTIAL_DUO'), true);
    assert.equal(isPaidTier('RESIDENTIAL_DUO'), true);
    assert.equal(isPaidTier(null), false);
  });
});
