import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { ledgerOf, parseLedger, reconcile } from './reminderLedger';
import type { PlannedReminder } from './reminderPlan';

function reminder(id: string, hour = 9, body = 'Service'): PlannedReminder {
  return { id, fireAt: new Date(2026, 5, 10, hour, 0, 0), title: 'Service due', body, assetId: 'a' };
}

describe('reconcile', () => {
  it('schedules everything on a first run', () => {
    const plan = [reminder('service:m1:7'), reminder('service:m1:0')];
    const { cancel, schedule } = reconcile(plan, {});
    assert.deepEqual(cancel, []);
    assert.deepEqual(schedule.map((entry) => entry.id), ['service:m1:7', 'service:m1:0']);
  });

  it('does nothing when the phone already matches the plan', () => {
    const plan = [reminder('service:m1:7')];
    const result = reconcile(plan, ledgerOf(plan), ['service:m1:7']);
    assert.deepEqual(result, { cancel: [], schedule: [] });
  });

  it('cancels a reminder whose service was completed or deleted', () => {
    const before = [reminder('service:m1:7'), reminder('service:m1:0')];
    const result = reconcile([reminder('service:m1:7')], ledgerOf(before));
    assert.deepEqual(result.cancel, ['service:m1:0']);
    assert.deepEqual(result.schedule, []);
  });

  it('reschedules only the reminder whose due date or time changed', () => {
    const before = [reminder('service:m1:7'), reminder('service:m1:0')];
    const after = [reminder('service:m1:7'), reminder('service:m1:0', 13)];
    const result = reconcile(after, ledgerOf(before));
    assert.deepEqual(result.schedule.map((entry) => entry.id), ['service:m1:0']);
    assert.deepEqual(result.cancel, []);
  });

  it('puts back a reminder the system lost, and removes a stray one', () => {
    const plan = [reminder('service:m1:7'), reminder('service:m1:0')];
    const result = reconcile(plan, ledgerOf(plan), ['service:m1:7', 'service:old:3']);
    assert.deepEqual(result.schedule.map((entry) => entry.id), ['service:m1:0']);
    assert.deepEqual(result.cancel, ['service:old:3']);
  });

  it('never touches notifications Regista did not schedule', () => {
    const result = reconcile([], {}, ['recall-123', 'somebody-else']);
    assert.deepEqual(result, { cancel: [], schedule: [] });
  });
});

describe('parseLedger', () => {
  it('reads a saved record and shrugs off damage', () => {
    assert.deepEqual(parseLedger('{"service:m1:0":"sig"}'), { 'service:m1:0': 'sig' });
    assert.deepEqual(parseLedger('{"a":1}'), {});
    assert.deepEqual(parseLedger('[1]'), {});
    assert.deepEqual(parseLedger('nope'), {});
    assert.deepEqual(parseLedger(null), {});
  });
});
