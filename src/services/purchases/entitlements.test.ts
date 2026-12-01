import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { SUBSCRIPTION_TIER_IDS } from '@/types/subscription';

import { TIER_ENTITLEMENT, TIER_PRODUCT, activeTierFromEntitlements, isoDay, matchesProduct } from './entitlements';

describe('plan names in the stores', () => {
  it('gives every plan its own entitlement and product', () => {
    assert.equal(new Set(Object.values(TIER_ENTITLEMENT)).size, SUBSCRIPTION_TIER_IDS.length);
    assert.equal(new Set(Object.values(TIER_PRODUCT)).size, SUBSCRIPTION_TIER_IDS.length);
  });
});

describe('activeTierFromEntitlements', () => {
  it('finds the plan from its entitlement', () => {
    assert.equal(activeTierFromEntitlements(['residential_duo']), 'RESIDENTIAL_DUO');
  });

  it('returns null when nothing relevant is active', () => {
    assert.equal(activeTierFromEntitlements([]), null);
    assert.equal(activeTierFromEntitlements(['something_else']), null);
  });

  it('prefers the larger plan when two are active', () => {
    assert.equal(activeTierFromEntitlements(['residential_solo', 'industrial_fleet']), 'INDUSTRIAL_FLEET');
  });
});

describe('matchesProduct', () => {
  it('matches Apple ids and Google subscription:base-plan ids', () => {
    assert.equal(matchesProduct('regista_residential_solo_monthly', 'RESIDENTIAL_SINGLE'), true);
    assert.equal(matchesProduct('regista_residential_solo_monthly:monthly', 'RESIDENTIAL_SINGLE'), true);
    assert.equal(matchesProduct('regista_residential_duo_monthly', 'RESIDENTIAL_SINGLE'), false);
  });
});

describe('isoDay', () => {
  it('keeps the date part of a timestamp and falls back otherwise', () => {
    assert.equal(isoDay('2026-11-24T03:00:00Z', '2000-01-01'), '2026-11-24');
    assert.equal(isoDay(null, '2000-01-01'), '2000-01-01');
    assert.equal(isoDay('soon', '2000-01-01'), '2000-01-01');
  });
});
