import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { makeMaintenanceItem } from '@/test/factories';

import { describeMaintenancePanel, groupMaintenance } from './groupMaintenance';

const TODAY = '2026-06-15';
const none = { overdue: 0, dueSoon: 0, completed: 0 };

describe('describeMaintenancePanel', () => {
  it('says all up to date when nothing needs attention', () => {
    assert.equal(describeMaintenancePanel([], none, TODAY).headline, 'All up to date');
  });

  it('counts tasks needing attention with the right verb', () => {
    assert.equal(describeMaintenancePanel([], { ...none, overdue: 1 }, TODAY).headline, '1 needs attention');
    assert.equal(describeMaintenancePanel([], { overdue: 1, dueSoon: 2, completed: 0 }, TODAY).headline, '3 need attention');
  });

  it('names the earliest pending task and ignores completed ones', () => {
    const items = [
      makeMaintenanceItem({ assetName: 'Done one', title: 'Oil', dueDate: '2026-05-01', completedDate: '2026-05-02' }),
      makeMaintenanceItem({ assetName: 'Later', title: 'Filter', dueDate: '2026-07-01' }),
      makeMaintenanceItem({ assetName: 'Boiler', title: 'Service', dueDate: '2026-06-10' }),
    ];
    assert.equal(
      describeMaintenancePanel(items, { overdue: 1, dueSoon: 0, completed: 1 }, TODAY).caption,
      'Next up: Boiler, Service, overdue by 5d.'
    );
  });

  it('words due today and due soon', () => {
    const today = [makeMaintenanceItem({ assetName: 'A', title: 'T', dueDate: TODAY })];
    assert.match(describeMaintenancePanel(today, none, TODAY).caption, /due today\.$/);
    const soon = [makeMaintenanceItem({ assetName: 'A', title: 'T', dueDate: '2026-06-18' })];
    assert.match(describeMaintenancePanel(soon, none, TODAY).caption, /due in 3d\.$/);
  });

  it('splits open tasks into overdue, due today and upcoming, and keeps completed as its own log', () => {
    const items = [
      makeMaintenanceItem({ id: 'late', dueDate: '2026-06-01' }),
      makeMaintenanceItem({ id: 'today', dueDate: TODAY }),
      makeMaintenanceItem({ id: 'soon', dueDate: '2026-07-01' }),
      makeMaintenanceItem({ id: 'done', dueDate: '2026-05-01', completedDate: '2026-05-02' }),
    ];
    assert.deepEqual(
      groupMaintenance(items, 'open', TODAY).map((section) => [section.key, section.data.map((item) => item.id)]),
      [
        ['overdue', ['late']],
        ['today', ['today']],
        ['upcoming', ['soon']],
      ]
    );
    assert.deepEqual(
      groupMaintenance(items, 'completed', TODAY).map((section) => section.data.map((item) => item.id)),
      [['done']]
    );
    assert.deepEqual(groupMaintenance([], 'open', TODAY), []);
  });

  it('explains an empty schedule, and a fully completed one', () => {
    assert.match(describeMaintenancePanel([], none, TODAY).caption, /Set a service interval/);
    assert.match(describeMaintenancePanel([], { ...none, completed: 4 }, TODAY).caption, /looked after/);
  });
});
