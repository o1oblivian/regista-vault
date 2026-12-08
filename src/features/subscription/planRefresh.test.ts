import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { Subscription } from '@/types/subscription';

import { getPublishedPlan, publishPlan, subscribePublishedPlan } from './planRefresh';

const PLAN: Subscription = {
  id: 'sub-1',
  tierId: 'RESIDENTIAL_SINGLE',
  name: 'Residential Solo',
  priceAud: 4.99,
  billingInterval: 'monthly',
  maxScreens: 1,
  isActive: true,
  startedAt: '2026-12-01',
  renewsAt: '2027-01-01',
};

describe('published plan', () => {
  it('tells every listener in the same turn a purchase is committed', () => {
    const seen: { plan: Subscription | null } = { plan: null };
    const stop = subscribePublishedPlan(() => {
      seen.plan = getPublishedPlan()?.plan ?? null;
    });
    publishPlan('pathik', PLAN);
    assert.equal(getPublishedPlan()?.ownerId, 'pathik');
    assert.equal(seen.plan?.tierId, 'RESIDENTIAL_SINGLE');
    publishPlan('pathik', null);
    assert.equal(getPublishedPlan()?.plan, null);
    stop();
  });
});
