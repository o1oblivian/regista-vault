import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { makeAsset, makeMaintenanceItem } from '@/test/factories';

import { buildReminderPlan, reminderPlanSignature } from './reminderPlan';

/** Local noon on 1 June 2026. */
const NOW = new Date(2026, 5, 1, 12, 0, 0);

describe('buildReminderPlan', () => {
  it('reminds 14 and 3 days before a warranty ends, at 9am', () => {
    const plan = buildReminderPlan({
      assets: [makeAsset({ id: 'a', name: 'Laptop', warrantyEndDate: '2026-07-15' })],
      maintenance: [],
      now: NOW,
    });
    assert.deepEqual(
      plan.map((reminder) => reminder.id),
      ['warranty:a:14', 'warranty:a:3']
    );
    assert.equal(plan[0].fireAt.getFullYear(), 2026);
    assert.equal(plan[0].fireAt.getMonth(), 6); // 1 Jul
    assert.equal(plan[0].fireAt.getDate(), 1);
    assert.equal(plan[0].fireAt.getHours(), 9);
    assert.equal(plan[1].fireAt.getMonth(), 6); // 12 Jul
    assert.equal(plan[1].fireAt.getDate(), 12);
  });

  it('skips reminders whose moment has already passed', () => {
    const plan = buildReminderPlan({
      assets: [makeAsset({ id: 'a', warrantyEndDate: '2026-06-10' })],
      maintenance: [],
      now: NOW,
    });
    // 14 days before is in the past; only the 3-day reminder remains.
    assert.deepEqual(
      plan.map((reminder) => reminder.id),
      ['warranty:a:3']
    );
  });

  it('ignores warranties that have already ended', () => {
    const plan = buildReminderPlan({
      assets: [makeAsset({ warrantyEndDate: '2026-01-01' })],
      maintenance: [],
      now: NOW,
    });
    assert.deepEqual(plan, []);
  });

  it('reminds three days before a service and on the day, for pending work only', () => {
    const plan = buildReminderPlan({
      assets: [],
      maintenance: [
        makeMaintenanceItem({ id: 'm1', title: 'Annual service', assetName: 'Watch', dueDate: '2026-06-10' }),
        makeMaintenanceItem({ id: 'm2', dueDate: '2026-06-12', completedDate: '2026-06-01' }),
      ],
      now: NOW,
    });
    assert.deepEqual(
      plan.map((reminder) => reminder.id),
      ['service:m1:3', 'service:m1:0']
    );
    assert.equal(plan[0].title, 'Service due in 3 days');
    assert.equal(plan[1].title, 'Service due today');
    assert.ok(plan[1].body.includes('Annual service'));
    assert.ok(plan[1].body.includes('Watch'));
  });

  it('asks whether a live listing has sold, and stays quiet once it has', () => {
    const checkAt = new Date(2026, 5, 4, 9, 0, 0).getTime();
    const listed = buildReminderPlan({
      assets: [makeAsset({ id: 'a', name: 'Barista', warrantyEndDate: '2026-06-02', listingStatus: 'listed', listingCheckAt: checkAt })],
      maintenance: [],
      now: NOW,
    });
    assert.ok(listed.some((reminder) => reminder.id === `listing:a:${checkAt}` && reminder.body === 'Has Barista sold yet?'));
    const sold = buildReminderPlan({
      assets: [makeAsset({ id: 'a', warrantyEndDate: '2026-07-15', listingStatus: 'sold', listingCheckAt: checkAt })],
      maintenance: [makeMaintenanceItem({ id: 'm', assetId: 'a', dueDate: '2026-06-05' })],
      now: NOW,
    });
    assert.equal(sold.some((reminder) => reminder.id.startsWith('listing:') || reminder.id.startsWith('service:')), false);
  });

  it('orders everything soonest first', () => {
    const plan = buildReminderPlan({
      assets: [makeAsset({ id: 'a', warrantyEndDate: '2026-12-31' })],
      maintenance: [makeMaintenanceItem({ id: 'm', dueDate: '2026-06-05' })],
      now: NOW,
    });
    const times = plan.map((reminder) => reminder.fireAt.getTime());
    assert.deepEqual(times, [...times].sort((a, b) => a - b));
    assert.equal(plan[0].id, 'service:m:3');
  });

  it('never returns more than the limit, keeping the soonest', () => {
    const assets = Array.from({ length: 40 }, (_, index) =>
      makeAsset({ id: `a${index}`, warrantyEndDate: `2027-0${(index % 9) + 1}-15` })
    );
    const plan = buildReminderPlan({ assets, maintenance: [], now: NOW, limit: 10 });
    assert.equal(plan.length, 10);
  });

  it('is deterministic: the same data gives the same signature', () => {
    const input = {
      assets: [makeAsset({ id: 'a', warrantyEndDate: '2026-09-01' })],
      maintenance: [],
      now: NOW,
    };
    assert.equal(
      reminderPlanSignature(buildReminderPlan(input)),
      reminderPlanSignature(buildReminderPlan({ ...input }))
    );
    const changed = buildReminderPlan({ ...input, assets: [makeAsset({ id: 'a', warrantyEndDate: '2026-09-02' })] });
    assert.notEqual(reminderPlanSignature(changed), reminderPlanSignature(buildReminderPlan(input)));
  });
});
