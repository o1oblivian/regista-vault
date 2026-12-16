import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { STARTER_ITEM_LIMIT } from '@/domain/subscription/tiers';
import type { HouseholdSeat } from '@/features/settings/planSummary';

import { planGate } from './planGate';
import { coveringPlanRow, coveringTierId, entitlementForAccount, sharedHouseholdId } from './householdEntitlement';

const SOLO: HouseholdSeat = { role: 'owner', planType: 'residential', planTier: 'solo', maxLinked: 1 };
const DUO: HouseholdSeat = { role: 'partner', planType: 'residential', planTier: 'duo', maxLinked: 2 };
const FLEET: HouseholdSeat = { role: 'technician', planType: 'industrial', planTier: 'fleet', maxLinked: 999 };

describe('household entitlement', () => {
  it('inherits the owner duo for a partner, and ignores the workspace they own themselves', () => {
    assert.equal(coveringTierId([SOLO, DUO]), 'RESIDENTIAL_DUO');
    assert.deepEqual(coveringPlanRow([SOLO, DUO]), {
      title: 'Residential Duo · Shared via Owner',
      subtitle: 'Included in household plan · Unlimited items. File an item as Work for trade categories.',
    });
  });

  it('keeps the larger paid household when the account belongs to more than one', () => {
    assert.equal(coveringTierId([DUO, FLEET]), 'INDUSTRIAL_FLEET');
    assert.equal(coveringPlanRow([DUO, FLEET])?.title, 'Commercial Fleet · Shared via Owner');
  });

  it('does not invent a plan for the owner, or for a partner on an unpaid seat', () => {
    assert.equal(coveringTierId([SOLO]), null);
    assert.equal(coveringTierId([{ role: 'partner', planType: 'residential', planTier: 'solo', maxLinked: 1 }]), null);
    assert.equal(coveringPlanRow([SOLO]), null);
  });

  it('lets the household plan cover the account when this phone has no plan of its own', () => {
    const tierId = entitlementForAccount({ localTierId: null, householdTierId: 'RESIDENTIAL_DUO' });
    assert.equal(tierId, 'RESIDENTIAL_DUO');
    assert.equal(planGate({ authStatus: 'signedIn', plan: { tierId }, canChoose: true, itemCount: 6 }), 'open');
    assert.equal(planGate({ authStatus: 'signedIn', plan: { tierId }, canChoose: true, itemCount: 40 }), 'open');
  });

  it('waits instead of opening the paywall while the household plan is still loading', () => {
    assert.equal(entitlementForAccount({ localTierId: null, householdTierId: undefined }), undefined);
    assert.equal(
      planGate({ authStatus: 'signedIn', plan: undefined, canChoose: true, itemCount: 6 }),
      'checking',
    );
  });

  it('still asks an unlinked account to choose a plan once the free items are used', () => {
    assert.equal(entitlementForAccount({ localTierId: null, householdTierId: null }), null);
    assert.equal(planGate({ authStatus: 'signedIn', plan: null, canChoose: true, itemCount: STARTER_ITEM_LIMIT }), 'needed');
  });

  it('keeps the plan saved on this phone when no household covers the account', () => {
    assert.equal(entitlementForAccount({ localTierId: 'RESIDENTIAL_DUO', householdTierId: null }), 'RESIDENTIAL_DUO');
  });

  it('shows the linked fleet, not the personal workspace a technician also owns', () => {
    const personal = { workspaceId: 'personal', role: 'owner', planType: 'residential', planTier: 'solo', maxLinked: 1 };
    const fleet = { workspaceId: 'fleet', role: 'technician', planType: 'industrial', planTier: 'fleet', maxLinked: 999 };
    assert.equal(sharedHouseholdId([personal, fleet]), 'fleet');
    assert.equal(coveringTierId([personal, fleet]), 'INDUSTRIAL_FLEET');
    assert.equal(coveringPlanRow([personal, fleet])?.title, 'Commercial Fleet · Shared via Owner');
    const tierId = entitlementForAccount({ localTierId: null, householdTierId: 'INDUSTRIAL_FLEET' });
    assert.equal(planGate({ authStatus: 'signedIn', plan: { tierId }, canChoose: true, itemCount: 7 }), 'open');
  });

  it('lets a fleet seat past the duo cap of two', () => {
    assert.equal(
      sharedHouseholdId([
        { workspaceId: 'duo', ...DUO },
        { workspaceId: 'crew', ...FLEET },
      ]),
      'crew',
    );
  });
});
