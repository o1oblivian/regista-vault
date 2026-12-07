import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { SUBSCRIPTION_TIER_IDS } from '@/types/subscription';

import {
  TIER_ENTITLEMENT,
  TIER_PRODUCT,
  activeTierFromEntitlements,
  entitlementForTier,
  isoDay,
  matchesProduct,
  tierFromActiveEntitlements,
} from './entitlements';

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
    assert.equal(matchesProduct('regista_vault_monthly', 'RESIDENTIAL_SINGLE'), true);
    assert.equal(matchesProduct('regista_vault_monthly:monthly-solo', 'RESIDENTIAL_SINGLE'), true);
    assert.equal(matchesProduct('regista_vault_residential_duo', 'RESIDENTIAL_DUO'), true);
    assert.equal(matchesProduct('regista_vault_industrial_solo:monthly', 'INDUSTRIAL_SOLO'), true);
    assert.equal(matchesProduct('regista_vault_industrial_fleet', 'INDUSTRIAL_FLEET'), true);
    assert.equal(matchesProduct('regista_residential_solo_weekly', 'RESIDENTIAL_SINGLE'), false);
    assert.equal(matchesProduct('regista_residential_duo_monthly', 'RESIDENTIAL_DUO'), false);
    assert.equal(matchesProduct('regista_industrial_solo_monthly', 'INDUSTRIAL_SOLO'), false);
  });
});

describe('tierFromActiveEntitlements', () => {
  it('uses residential_solo when that entitlement is active', () => {
    assert.equal(tierFromActiveEntitlements({ residential_solo: { productIdentifier: 'other' } }), 'RESIDENTIAL_SINGLE');
  });

  it('accepts another entitlement attached to the Solo product', () => {
    const active = { vault_access: { productIdentifier: 'regista_vault_monthly' } };
    assert.equal(tierFromActiveEntitlements(active), 'RESIDENTIAL_SINGLE');
    assert.equal(entitlementForTier(active, 'RESIDENTIAL_SINGLE')?.productIdentifier, 'regista_vault_monthly');
  });

  it('returns null when the store has no active entitlement', () => {
    assert.equal(tierFromActiveEntitlements({}), null);
  });
});

describe('isoDay', () => {
  it('keeps the date part of a timestamp and falls back otherwise', () => {
    assert.equal(isoDay('2026-11-24T03:00:00Z', '2000-01-01'), '2026-11-24');
    assert.equal(isoDay(null, '2000-01-01'), '2000-01-01');
    assert.equal(isoDay('soon', '2000-01-01'), '2000-01-01');
  });
});
