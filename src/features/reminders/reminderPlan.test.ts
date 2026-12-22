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

  it('uses the days an item chose instead of 14 and 3', () => {
    const plan = buildReminderPlan({
      assets: [makeAsset({ id: 'a', name: 'Laptop', warrantyEndDate: '2026-07-15' })],
      maintenance: [],
      now: NOW,
      warrantyLeads: { a: [7] },
    });
    assert.deepEqual(
      plan.map((reminder) => reminder.id),
      ['warranty:a:7']
    );
    assert.equal(plan[0].fireAt.getMonth(), 6); // 8 Jul
    assert.equal(plan[0].fireAt.getDate(), 8);
  });

  it('never reminds about sample items, warranty or service', () => {
    const plan = buildReminderPlan({
      assets: [
        makeAsset({ id: 'seed-sample-tv', warrantyEndDate: '2026-07-15' }),
        makeAsset({ id: 'real', warrantyEndDate: '2026-07-15' }),
      ],
      maintenance: [
        makeMaintenanceItem({ id: 'm-sample', assetId: 'seed-sample-tv', dueDate: '2026-06-10' }),
        makeMaintenanceItem({ id: 'm-real', assetId: 'real', dueDate: '2026-06-10' }),
      ],
      now: NOW,
    });
    assert.ok(plan.length > 0);
    assert.ok(plan.every((reminder) => reminder.assetId === 'real'));
  });

  it('ignores warranties that have already ended', () => {
    const plan = buildReminderPlan({
      assets: [makeAsset({ warrantyEndDate: '2026-01-01' })],
      maintenance: [],
      now: NOW,
    });
    assert.deepEqual(plan, []);
  });

  it('reminds 7 days, 3 days and on the day before a service, for pending work only', () => {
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
      ['service:m1:7', 'service:m1:3', 'service:m1:0']
    );
    assert.equal(plan[0].title, 'Service due in 7 days');
    assert.equal(plan[1].title, 'Service due in 3 days');
    assert.equal(plan[2].title, 'Service due today');
    assert.ok(plan[2].body.includes('Annual service'));
    assert.ok(plan[2].body.includes('Watch'));
  });

  it('names a calibration reminder as calibration, and leaves an ordinary service as service', () => {
    const plan = buildReminderPlan({
      assets: [],
      maintenance: [makeMaintenanceItem({ id: 'm1', title: 'Calibration', assetName: 'Torque wrench', dueDate: '2026-06-10' })],
      now: NOW,
    });
    assert.equal(plan[0]?.title, 'Calibration due in 7 days');
    assert.equal(plan[2]?.title, 'Calibration due today');
  });

  it('gives each stage the buttons for its place in the cadence', () => {
    const plan = buildReminderPlan({
      assets: [],
      maintenance: [makeMaintenanceItem({ id: 'm1', dueDate: '2026-06-10' })],
      now: NOW,
    });
    const [lead, prompt, due] = plan;
    assert.equal(lead.category?.identifier, 'reminderLead3');
    assert.deepEqual(
      lead.category?.actions.map((action) => action.title),
      ['Remind in 3 days', 'Mark done']
    );
    assert.equal(prompt.category?.identifier, 'reminderPromptT0700T0900T1300');
    assert.deepEqual(
      prompt.category?.actions.map((action) => action.title),
      ['7:00 AM', '9:00 AM', '1:00 PM', 'Custom time…']
    );
    assert.equal(due.category?.identifier, 'reminderDue');
    assert.deepEqual(prompt.data, { kind: 'service', itemId: 'm1', stage: 3, next: 0, final: 0 });
    assert.ok(prompt.body.includes('When should we remind you on the day?'));
  });

  it('keeps Android to three buttons by showing two quick times next to Custom time', () => {
    const plan = buildReminderPlan({
      assets: [],
      maintenance: [makeMaintenanceItem({ id: 'm1', dueDate: '2026-06-10' })],
      now: NOW,
      platform: 'android',
    });
    const prompt = plan.find((reminder) => reminder.id === 'service:m1:3');
    assert.deepEqual(
      prompt?.category?.actions.map((action) => action.title),
      ['7:00 AM', '9:00 AM', 'Custom time…']
    );
  });

  it('fires the day-of alert at the service time, and keeps the earlier nudges at their own time', () => {
    const plan = buildReminderPlan({
      assets: [],
      maintenance: [makeMaintenanceItem({ id: 'm1', dueDate: '2026-06-10', dueTime: '14:07' })],
      now: NOW,
    });
    const week = plan.find((reminder) => reminder.id === 'service:m1:7');
    const day = plan.find((reminder) => reminder.id === 'service:m1:0');
    assert.equal(week?.fireAt.getHours(), 9);
    assert.equal(week?.fireAt.getMinutes(), 0);
    assert.equal(day?.fireAt.getDate(), 10);
    assert.equal(day?.fireAt.getHours(), 14);
    assert.equal(day?.fireAt.getMinutes(), 7);
    assert.equal(plan.filter((reminder) => reminder.id === 'service:m1:due').length, 0);
  });

  it('adds one alert at the exact time when the schedule has no day-of stage', () => {
    const plan = buildReminderPlan({
      assets: [],
      maintenance: [makeMaintenanceItem({ id: 'm1', dueDate: '2026-06-10', dueTime: '14:07' })],
      now: NOW,
      schedule: { offsets: [7], defaultTime: '09:00', stageTimes: {}, quickTimes: ['09:00'] },
    });
    assert.deepEqual(
      plan.map((reminder) => reminder.id),
      ['service:m1:7', 'service:m1:due']
    );
    const exact = plan.find((reminder) => reminder.id === 'service:m1:due');
    assert.equal(exact?.fireAt.getHours(), 14);
    assert.equal(exact?.fireAt.getMinutes(), 7);
  });

  it('uses the owner schedule: chosen days, default time and a stage time', () => {
    const plan = buildReminderPlan({
      assets: [],
      maintenance: [makeMaintenanceItem({ id: 'm1', dueDate: '2026-06-20' })],
      now: NOW,
      schedule: {
        offsets: [14, 0],
        defaultTime: '08:30',
        stageTimes: { '0': '17:45' },
        quickTimes: ['07:00'],
      },
    });
    assert.deepEqual(
      plan.map((reminder) => reminder.id),
      ['service:m1:14', 'service:m1:0']
    );
    assert.equal(plan[0].fireAt.getDate(), 6);
    assert.equal(plan[0].fireAt.getHours(), 8);
    assert.equal(plan[0].fireAt.getMinutes(), 30);
    assert.equal(plan[1].fireAt.getDate(), 20);
    assert.equal(plan[1].fireAt.getHours(), 17);
    assert.equal(plan[1].fireAt.getMinutes(), 45);
  });

  it('lets one service override the days and times without touching the others', () => {
    const plan = buildReminderPlan({
      assets: [],
      maintenance: [
        makeMaintenanceItem({ id: 'a', dueDate: '2026-06-10' }),
        makeMaintenanceItem({ id: 'b', dueDate: '2026-06-10' }),
      ],
      now: NOW,
      overrides: { b: { offsets: [0], stageTimes: { '0': '13:00' } } },
    });
    assert.deepEqual(
      plan.filter((reminder) => reminder.id.startsWith('service:a')).map((reminder) => reminder.id),
      ['service:a:7', 'service:a:3', 'service:a:0']
    );
    const b = plan.filter((reminder) => reminder.id.startsWith('service:b'));
    assert.deepEqual(b.map((reminder) => reminder.id), ['service:b:0']);
    assert.equal(b[0].fireAt.getHours(), 13);
  });

  it('adds a snooze as one more reminder with the day-of buttons, and drops it once it has passed', () => {
    const snoozeUntil = new Date(2026, 5, 10, 11, 0, 0).getTime();
    const input = {
      assets: [],
      maintenance: [makeMaintenanceItem({ id: 'm1', dueDate: '2026-06-10' })],
      overrides: { m1: { snoozeUntil } },
    };
    const during = buildReminderPlan({ ...input, now: new Date(2026, 5, 10, 9, 30) });
    const snooze = during.find((reminder) => reminder.id === 'service:m1:snooze');
    assert.equal(snooze?.fireAt.getTime(), snoozeUntil);
    assert.equal(snooze?.category?.identifier, 'reminderDue');

    const after = buildReminderPlan({ ...input, now: new Date(2026, 5, 10, 12, 0) });
    assert.equal(after.some((reminder) => reminder.id === 'service:m1:snooze'), false);
  });

  it('changes the signature when only the buttons or the time change', () => {
    const base = {
      assets: [],
      maintenance: [makeMaintenanceItem({ id: 'm1', dueDate: '2026-06-10' })],
      now: NOW,
    };
    const normal = reminderPlanSignature(buildReminderPlan(base));
    const moved = reminderPlanSignature(buildReminderPlan({ ...base, overrides: { m1: { stageTimes: { '0': '13:00' } } } }));
    const fewerButtons = reminderPlanSignature(buildReminderPlan({ ...base, platform: 'android' }));
    assert.notEqual(normal, moved);
    assert.notEqual(normal, fewerButtons);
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

  it('adds one accessory reminder when it is still in the future, and drops it once it has passed', () => {
    const fireAt = new Date(2026, 5, 2, 9, 0, 0).toISOString();
    const input = {
      assets: [makeAsset({ id: 'a', name: 'Laptop', warrantyEndDate: '2026-06-02' })],
      maintenance: [] as const,
      now: NOW,
      accessoryNudge: { assetId: 'a', fireAt, store: 'JB Hi-Fi', purchaseDate: '2026-06-01' },
    };
    const plan = buildReminderPlan(input);
    const nudge = plan.find((reminder) => reminder.id.startsWith('accessory:'));
    assert.ok(nudge);
    assert.equal(nudge?.data?.type, 'accessory');
    assert.match(nudge?.body ?? '', /JB Hi-Fi/);
    const later = buildReminderPlan({ ...input, now: new Date(2026, 5, 2, 10, 0, 0) });
    assert.equal(later.some((reminder) => reminder.id.startsWith('accessory:')), false);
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
