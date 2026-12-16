import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { inheritedPlanRow, inheritedTierId, planScope, planSubtitle } from './planSummary';

describe('plan summary', () => {
  it('says a household plan lifts the item limit and keeps household categories', () => {
    assert.equal(planScope(false, null, null), 'Unlimited items. File an item as Work for trade categories.');
  });

  it('says a commercial plan keeps business categories, with the trade and crew when known', () => {
    assert.equal(planScope(true, null, null), 'Unlimited items, business categories.');
    assert.equal(planScope(true, 'electrician', 'crew'), 'Electrician · A bigger crew. Unlimited items, business categories.');
  });

  it('names nothing a plan does not hold back', () => {
    for (const commercial of [false, true]) {
      assert.doesNotMatch(planScope(commercial, null, null), /pack|export|alert|accountant/i);
    }
  });

  it('puts the plan status first and what it covers second', () => {
    assert.equal(
      planSubtitle('Active · renews 5 Jan 2027', false, null, null),
      'Active · renews 5 Jan 2027\nUnlimited items. File an item as Work for trade categories.'
    );
  });

  it('invites a choice when there is no plan yet', () => {
    assert.match(planSubtitle(null, false, null, null), /^See what each plan includes\./);
  });
});

describe('inheritedPlanRow', () => {
  it('covers a partner on a paid household plan without asking them to buy one', () => {
    assert.deepEqual(inheritedPlanRow({ role: 'partner', planType: 'residential', planTier: 'duo', maxLinked: 2 }), {
      title: 'Residential Duo · Shared via Owner',
      subtitle: 'Included in household plan · Unlimited items. File an item as Work for trade categories.',
    });
    assert.deepEqual(inheritedPlanRow({ role: 'technician', planType: 'industrial', planTier: 'fleet', maxLinked: 999 }), {
      title: 'Commercial Fleet · Shared via Owner',
      subtitle: 'Included in household plan · Unlimited items, business categories.',
    });
    assert.deepEqual(inheritedPlanRow({ role: 'partner', planType: 'industrial', planTier: 'solo', maxLinked: 1 }), {
      title: 'Commercial Solo · Shared via Owner',
      subtitle: 'Included in household plan · Unlimited items, business categories.',
    });
  });

  it('leaves the owner, and a household with no paid plan, to choose for themselves', () => {
    assert.equal(inheritedPlanRow({ role: 'owner', planType: 'residential', planTier: 'duo', maxLinked: 2 }), null);
    assert.equal(inheritedPlanRow({ role: 'partner', planType: 'residential', planTier: 'solo', maxLinked: 1 }), null);
  });

  it('reads a duo seat count when the tier name has not caught up', () => {
    assert.equal(inheritedTierId({ role: 'partner', planType: 'residential', planTier: 'solo', maxLinked: 2 }), 'RESIDENTIAL_DUO');
    assert.equal(
      inheritedPlanRow({ role: 'partner', planType: 'residential', planTier: 'solo', maxLinked: 2 })?.title,
      'Residential Duo · Shared via Owner',
    );
  });
});
