import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { stageRoles } from '@/domain/reminders/reminderSchedule';

import {
  categoryForStage,
  parseActionId,
  reduceOverride,
  remindLabel,
  stageData,
  TWO_HOURS_MS,
  type ReduceContext,
} from './reminderActions';

const DEFAULT_ID = 'expo.modules.notifications.actions.DEFAULT';
const NOW = new Date(2026, 5, 10, 9, 0, 0);
const DATA = { assetId: 'a', itemId: 'm1', stage: 3, next: 0, final: 0 };

function context(overrides: Partial<ReduceContext> = {}): ReduceContext {
  return { data: DATA, offsets: [7, 3, 0], now: NOW, finalTime: '09:00', ...overrides };
}

describe('categoryForStage', () => {
  const [lead, prompt, due] = stageRoles([7, 3, 0]);
  const quick = ['07:00', '09:00', '13:00'];

  it('offers "Remind in 3 days" and done on the first stage', () => {
    const category = categoryForStage(lead, quick);
    assert.equal(category.identifier, 'reminderLead3');
    assert.deepEqual(
      category.actions.map((action) => [action.identifier, action.title]),
      [
        ['remindNext', 'Remind in 3 days'],
        ['complete', 'Mark done'],
      ]
    );
  });

  it('offers the quick times and Custom time on the 3-day stage', () => {
    const category = categoryForStage(prompt, quick);
    assert.deepEqual(
      category.actions.map((action) => [action.identifier, action.title]),
      [
        ['at0700', '7:00 AM'],
        ['at0900', '9:00 AM'],
        ['at1300', '1:00 PM'],
        ['custom', 'Custom time…'],
      ]
    );
    assert.equal(category.actions.find((action) => action.identifier === 'custom')?.needsApp, true);
    assert.equal(category.actions.filter((action) => action.needsApp).length, 1);
  });

  it('never uses a colon or dash in a category id, which the system forbids', () => {
    for (const stage of stageRoles([14, 7, 3, 0])) {
      const { identifier } = categoryForStage(stage, quick);
      assert.match(identifier, /^[A-Za-z0-9]+$/);
    }
  });

  it('offers snooze, tomorrow and complete on the day', () => {
    assert.deepEqual(
      categoryForStage(due, quick).actions.map((action) => action.title),
      ['Snooze 2 hours', 'Tomorrow', 'Mark complete']
    );
  });

  it('holds Android to three buttons', () => {
    const android = categoryForStage(prompt, quick, 'android');
    assert.equal(android.actions.length, 3);
    assert.equal(android.actions[2].identifier, 'custom');
  });

  it('puts the day count in the label', () => {
    assert.equal(remindLabel(1), 'Remind in 1 day');
    assert.equal(remindLabel(0), 'Remind on the day');
  });
});

describe('parseActionId', () => {
  it('reads each button', () => {
    assert.deepEqual(parseActionId('remindNext', DEFAULT_ID), { type: 'remindNext' });
    assert.deepEqual(parseActionId('at1300', DEFAULT_ID), { type: 'time', time: '13:00' });
    assert.deepEqual(parseActionId('custom', DEFAULT_ID), { type: 'custom' });
    assert.deepEqual(parseActionId('snoozeTwoHours', DEFAULT_ID), { type: 'snooze', until: 'twoHours' });
    assert.deepEqual(parseActionId('snoozeTomorrow', DEFAULT_ID), { type: 'snooze', until: 'tomorrow' });
    assert.deepEqual(parseActionId('complete', DEFAULT_ID), { type: 'complete' });
  });

  it('treats a tap and anything unknown as opening the item', () => {
    assert.deepEqual(parseActionId(DEFAULT_ID, DEFAULT_ID), { type: 'open' });
    assert.deepEqual(parseActionId('somethingNew', DEFAULT_ID), { type: 'open' });
    assert.deepEqual(parseActionId('at9999', DEFAULT_ID), { type: 'open' });
  });
});

describe('stageData', () => {
  it('reads a service notification and refuses anything else', () => {
    assert.deepEqual(stageData({ kind: 'service', ...DATA }), DATA);
    assert.equal(stageData({ assetId: 'a' }), null);
    assert.equal(stageData(undefined), null);
    assert.equal(stageData({ kind: 'service', assetId: 'a', itemId: 'm1', stage: 'x', final: 0 }), null);
  });
});

describe('reduceOverride', () => {
  it('"Remind in 3 days" changes nothing when the 3-day stage is already on', () => {
    const data = { ...DATA, stage: 7, next: 3 };
    assert.equal(reduceOverride(undefined, { type: 'remindNext' }, context({ data })), undefined);
  });

  it('"Remind in 3 days" switches the 3-day stage on for a service that had it off', () => {
    const data = { ...DATA, stage: 7, next: 3 };
    const next = reduceOverride(undefined, { type: 'remindNext' }, context({ data, offsets: [7, 0] }));
    assert.deepEqual(next, { offsets: [7, 3, 0] });
  });

  it('a quick time sets the due-date reminder to that hour and minute', () => {
    const next = reduceOverride(undefined, { type: 'time', time: '13:00' }, context());
    assert.deepEqual(next, { stageTimes: { '0': '13:00' } });
  });

  it('a quick time switches the day-of stage on if it was off, and keeps other settings', () => {
    const next = reduceOverride(
      { defaultTime: '08:00' },
      { type: 'time', time: '07:00' },
      context({ offsets: [7, 3] })
    );
    assert.deepEqual(next, { offsets: [7, 3, 0], defaultTime: '08:00', stageTimes: { '0': '07:00' } });
  });

  it('snooze waits two hours from now', () => {
    const next = reduceOverride(undefined, { type: 'snooze', until: 'twoHours' }, context());
    assert.deepEqual(next, { snoozeUntil: NOW.getTime() + TWO_HOURS_MS });
  });

  it('tomorrow waits until the same time of day next day', () => {
    const next = reduceOverride(undefined, { type: 'snooze', until: 'tomorrow' }, context({ finalTime: '07:30' }));
    assert.equal(next?.snoozeUntil, new Date(2026, 5, 11, 7, 30, 0, 0).getTime());
  });

  it('open, custom and complete leave the settings alone', () => {
    const current = { stageTimes: { '0': '08:00' } };
    assert.equal(reduceOverride(current, { type: 'open' }, context()), current);
    assert.equal(reduceOverride(current, { type: 'custom' }, context()), current);
    assert.equal(reduceOverride(current, { type: 'complete' }, context()), current);
  });
});
