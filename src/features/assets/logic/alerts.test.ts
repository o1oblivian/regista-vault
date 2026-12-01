import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { isoDateFromToday } from '@/lib/dates';
import { makeAsset, makeMaintenanceItem } from '@/test/factories';

import { ALERT_WINDOW_DAYS, getDueStatus, isAlertDue } from './dueStatus';
import { describeAlertTiming, selectSmartAlerts } from './smartAlerts';

describe('getDueStatus', () => {
  it('is overdue before today, soon through the alert window, ok after it', () => {
    assert.equal(getDueStatus(-1), 'overdue');
    assert.equal(getDueStatus(0), 'soon');
    assert.equal(getDueStatus(ALERT_WINDOW_DAYS), 'soon');
    assert.equal(getDueStatus(ALERT_WINDOW_DAYS + 1), 'ok');
  });
});

describe('isAlertDue', () => {
  it('is false without a service date', () => {
    assert.equal(isAlertDue(makeAsset()), false);
  });

  it('is true for an overdue or imminent service', () => {
    assert.equal(isAlertDue(makeAsset({ nextServiceDate: isoDateFromToday(-3) })), true);
    assert.equal(isAlertDue(makeAsset({ nextServiceDate: isoDateFromToday(5) })), true);
    assert.equal(isAlertDue(makeAsset({ nextServiceDate: isoDateFromToday(90) })), false);
  });
});

describe('selectSmartAlerts', () => {
  it('keeps pending items that are overdue or soon, most urgent first', () => {
    const alerts = selectSmartAlerts([
      makeMaintenanceItem({ title: 'later', dueDate: isoDateFromToday(20) }),
      makeMaintenanceItem({ title: 'very late', dueDate: isoDateFromToday(-10) }),
      makeMaintenanceItem({ title: 'far', dueDate: isoDateFromToday(120) }),
      makeMaintenanceItem({ title: 'done', dueDate: isoDateFromToday(-5), completedDate: isoDateFromToday(-1) }),
    ]);
    assert.deepEqual(
      alerts.map((alert) => alert.item.title),
      ['very late', 'later']
    );
    assert.equal(alerts[0].isOverdue, true);
    assert.equal(alerts[1].isOverdue, false);
  });
});

describe('describeAlertTiming', () => {
  it('words overdue, today and upcoming distinctly', () => {
    assert.equal(describeAlertTiming({ daysUntilDue: -13 }), 'overdue by 13d');
    assert.equal(describeAlertTiming({ daysUntilDue: 0 }), 'due today');
    assert.equal(describeAlertTiming({ daysUntilDue: 4 }), 'due in 4d');
  });
});
