import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { STARTER_ITEM_LIMIT, SUBSCRIPTION_TIERS, findTier } from '@/domain/subscription/tiers';

import {
  changePlanConfirm,
  changePlanWarning,
  endPlanWarning,
  linkedAccountLine,
  linkedPlanNotice,
  linkedPlanPays,
  linkedPlanStatus,
  planBrowseStatus,
  planChanges,
  planHasLinkedAccount,
  planIncludes,
  planScope,
  tierChangeLine,
} from './planLayout';

describe('planIncludes', () => {
  it('describes Duo as shared accounts, on the same lines as its plan card', () => {
    assert.deepEqual(planIncludes('RESIDENTIAL_DUO'), findTier('RESIDENTIAL_DUO').features);
    assert.ok(planIncludes('RESIDENTIAL_DUO').some((line) => /2 linked accounts/.test(line)));
  });

  it('opens every plan with what it takes away: the free item limit', () => {
    for (const tier of SUBSCRIPTION_TIERS) {
      assert.equal(planIncludes(tier.id)[0], `Unlimited items, instead of the ${STARTER_ITEM_LIMIT} free`);
    }
  });

  it('does not sell what is free on every plan', () => {
    const free = /warranty (countdown|alert)|recall|proof of purchase|claim|dossier|accountant|export|biometric/i;
    for (const tier of SUBSCRIPTION_TIERS) {
      for (const line of planIncludes(tier.id)) assert.doesNotMatch(line, free, `${tier.id}: ${line}`);
    }
  });
});

describe('linked plan page', () => {
  it('says who pays in one line, and keeps the unlink footnote', () => {
    assert.equal(linkedPlanStatus('2 of 2 accounts linked'), 'Shared via Owner · 2 of 2 accounts linked');
    assert.equal(linkedPlanPays(), 'The owner pays for this plan.');
    assert.equal(linkedPlanNotice(), 'If the owner unlinks this account, this email chooses its own plan.');
  });
});

describe('plan comparison', () => {
  it('names the seat and category scope of each plan', () => {
    assert.equal(planScope('RESIDENTIAL_SINGLE'), '1 account · household categories');
    assert.equal(planScope('RESIDENTIAL_DUO'), '2 accounts on one ledger · household categories');
    assert.equal(planScope('INDUSTRIAL_SOLO'), '1 account · commercial categories');
    assert.match(planScope('INDUSTRIAL_FLEET'), /Unlimited technician seats/);
  });

  it('tags the payer as Current and a linked account as Included', () => {
    assert.equal(planBrowseStatus('RESIDENTIAL_DUO', 'RESIDENTIAL_DUO', null), 'Current');
    assert.equal(planBrowseStatus('RESIDENTIAL_DUO', null, 'RESIDENTIAL_DUO'), 'Included');
    assert.equal(planBrowseStatus('RESIDENTIAL_SINGLE', 'RESIDENTIAL_DUO', null), null);
    assert.equal(planBrowseStatus('INDUSTRIAL_FLEET', 'RESIDENTIAL_DUO', 'INDUSTRIAL_FLEET'), 'Included');
  });

  it('uses a live price tag on a change row when one is supplied', () => {
    assert.equal(
      tierChangeLine('INDUSTRIAL_SOLO', '$14.99 AUD / mo').subtitle,
      '$14.99 AUD / mo · 1 account, unlimited items & commercial categories',
    );
    assert.equal(
      planChanges('RESIDENTIAL_DUO', () => '$7.49 AUD / mo')[0]?.subtitle,
      '$7.49 AUD / mo · 1 account, this ledger only',
    );
  });
});

describe('planChanges', () => {
  it('lists Commercial Solo and Commercial Fleet as their own rows under Duo', () => {
    assert.deepEqual(planChanges('RESIDENTIAL_DUO'), [
      { kind: 'tier', tierId: 'RESIDENTIAL_SINGLE', title: 'Residential Solo', subtitle: '$4.99 · 1 account, this ledger only' },
      {
        kind: 'tier',
        tierId: 'INDUSTRIAL_SOLO',
        title: 'Commercial Solo',
        subtitle: '$9.99 / mo · 1 account, unlimited items & commercial categories',
      },
      {
        kind: 'tier',
        tierId: 'INDUSTRIAL_FLEET',
        title: 'Commercial Fleet',
        subtitle: '$19.99 / mo · unlimited technician seats on one shared fleet ledger, unlimited items & commercial categories',
      },
    ]);
  });

  it('offers Duo as an upgrade from Solo, then both commercial plans', () => {
    const changes = planChanges('RESIDENTIAL_SINGLE');
    assert.deepEqual(
      changes.map((change) => change.tierId),
      ['RESIDENTIAL_DUO', 'INDUSTRIAL_SOLO', 'INDUSTRIAL_FLEET'],
    );
    assert.equal(changes[0]?.subtitle, '$6.99 · 2 accounts on one ledger');
  });

  it('lists both residential plans and Commercial Solo under Fleet', () => {
    assert.deepEqual(
      planChanges('INDUSTRIAL_FLEET').map((change) => change.tierId),
      ['RESIDENTIAL_SINGLE', 'RESIDENTIAL_DUO', 'INDUSTRIAL_SOLO'],
    );
  });
});

describe('linkedAccountLine', () => {
  it('counts a full Duo the same way Household does', () => {
    assert.equal(linkedAccountLine({ planMax: 2, memberCount: 2, householdMax: 2 }), '2 of 2 accounts linked');
  });

  it('uses the plan size until the household has loaded', () => {
    assert.equal(linkedAccountLine({ planMax: 2, memberCount: null, householdMax: null }), '2 accounts');
  });

  it('does not print a fleet limit of 999', () => {
    assert.equal(linkedAccountLine({ planMax: -1, memberCount: 3, householdMax: 999 }), '3 accounts linked');
  });
});

describe('plan warnings', () => {
  it('tells a linked household what a change and an ending do', () => {
    assert.equal(planHasLinkedAccount([{ role: 'owner' }, { role: 'partner' }], 2), true);
    assert.equal(planHasLinkedAccount([{ role: 'owner' }], 2), false);
    assert.equal(planHasLinkedAccount(null, 2), true);
    assert.equal(planHasLinkedAccount(null, 1), false);
    assert.match(changePlanWarning('Residential Duo', true, false), /linked account loses this plan/);
    assert.equal(endPlanWarning(true), 'The linked account loses this plan. Items stay.');
    assert.match(endPlanWarning(false), /removes the plan/);
  });
});

describe('changePlanConfirm', () => {
  it('frames Duo to Fleet as an upgrade and explains the linked account removal', () => {
    assert.deepEqual(changePlanConfirm('RESIDENTIAL_DUO', 'INDUSTRIAL_FLEET', 'Residential Duo', true), {
      title: 'Upgrade to Commercial Fleet?',
      body: 'Your existing items stay safe. Because Commercial and Residential use different categories, your linked account will be removed from Residential Duo—you can re-invite them as a technician seat anytime on your Fleet ledger.',
      confirm: 'Upgrade to Fleet',
      cancel: 'Keep plan',
    });
  });

  it('keeps the standard confirmation for every other plan change', () => {
    assert.deepEqual(changePlanConfirm('RESIDENTIAL_DUO', 'INDUSTRIAL_SOLO', 'Residential Duo', true), {
      title: 'Change to Commercial Solo?',
      body: 'This replaces Residential Duo. Commercial and Residential use different categories. The linked account loses this plan. Items stay.',
      confirm: 'Change plan',
      cancel: 'Keep plan',
    });
    assert.equal(changePlanConfirm('RESIDENTIAL_DUO', 'RESIDENTIAL_SINGLE', 'Residential Duo', false).title, 'Change to Residential Solo?');
  });
});
