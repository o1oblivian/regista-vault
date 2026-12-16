import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  DEFAULT_SCHEDULE,
  diffOverride,
  draftFromOverride,
  clockFromTime,
  describeServiceWhen,
  formatTimeLabel,
  timeFromClock,
  normalizeTime,
  parseOverrides,
  parseSchedule,
  resolveSchedule,
  sanitizeOffsets,
  stageFireAt,
  stageRoles,
  summarizeOffsets,
  timeForStage,
  type ReminderSchedule,
} from './reminderSchedule';

const GLOBAL: ReminderSchedule = { ...DEFAULT_SCHEDULE, offsets: [7, 3, 0], stageTimes: {}, quickTimes: ['07:00', '09:00', '13:00'] };

describe('time of day', () => {
  it('reads 24 hour times and rejects anything else', () => {
    assert.equal(normalizeTime('9:05'), '09:05');
    assert.equal(normalizeTime('23:59'), '23:59');
    assert.equal(normalizeTime('24:00'), null);
    assert.equal(normalizeTime('09:60'), null);
    assert.equal(normalizeTime('nine'), null);
    assert.equal(normalizeTime(900), null);
  });

  it('describes a next service as a date and a time, and 9:00 AM when the time was never chosen', () => {
    assert.equal(describeServiceWhen(undefined, '14:00'), 'None scheduled');
    assert.equal(describeServiceWhen('2026-12-20', undefined), `${describeServiceWhen('2026-12-20', '09:00')}`);
    assert.match(describeServiceWhen('2026-12-20', '14:07'), /2:07 PM$/);
  });

  it('writes the time the way the phone clock reads', () => {
    assert.equal(formatTimeLabel('07:00'), '7:00 AM');
    assert.equal(formatTimeLabel('13:00'), '1:00 PM');
    assert.equal(formatTimeLabel('00:15'), '12:15 AM');
    assert.equal(formatTimeLabel('12:00'), '12:00 PM');
  });

  it('turns a clock face into a 24 hour time, and rejects an hour or minute that is not on a clock', () => {
    assert.deepEqual(clockFromTime('11:30'), { hour: '11', minute: '30', meridiem: 'AM' });
    assert.deepEqual(clockFromTime('00:05'), { hour: '12', minute: '05', meridiem: 'AM' });
    assert.deepEqual(clockFromTime('12:00'), { hour: '12', minute: '00', meridiem: 'PM' });
    assert.deepEqual(clockFromTime('23:05'), { hour: '11', minute: '05', meridiem: 'PM' });
    assert.equal(timeFromClock('11', '30', 'AM'), '11:30');
    assert.equal(timeFromClock('11', '30', 'PM'), '23:30');
    assert.equal(timeFromClock('12', '0', 'AM'), '00:00');
    assert.equal(timeFromClock('12', '0', 'PM'), '12:00');
    assert.equal(timeFromClock('9', '7', 'AM'), '09:07');
    assert.equal(timeFromClock('0', '30', 'AM'), null);
    assert.equal(timeFromClock('13', '00', 'PM'), null);
    assert.equal(timeFromClock('11', '60', 'AM'), null);
    assert.equal(timeFromClock('', '30', 'AM'), null);
  });
});

describe('defaults', () => {
  it('starts at 7 days, 3 days and the day itself, with 7:00, 9:00 and 1:00 pm quick times', () => {
    assert.deepEqual(DEFAULT_SCHEDULE.offsets, [7, 3, 0]);
    assert.equal(DEFAULT_SCHEDULE.defaultTime, '09:00');
    assert.deepEqual(DEFAULT_SCHEDULE.quickTimes, ['07:00', '09:00', '13:00']);
    assert.deepEqual(parseSchedule(null), DEFAULT_SCHEDULE);
  });

  it('repairs a damaged saved schedule field by field', () => {
    const schedule = parseSchedule(
      JSON.stringify({ offsets: [3, 3, -1, 99, 'x', 14], defaultTime: 'late', stageTimes: { '3': '18:00', x: '10:00' }, quickTimes: [] })
    );
    assert.deepEqual(schedule.offsets, [14, 3]);
    assert.equal(schedule.defaultTime, '09:00');
    assert.deepEqual(schedule.stageTimes, { '3': '18:00' });
    assert.deepEqual(schedule.quickTimes, ['07:00', '09:00', '13:00']);
    assert.deepEqual(parseSchedule('not json'), DEFAULT_SCHEDULE);
  });

  it('keeps at most four stages and three quick times', () => {
    assert.deepEqual(sanitizeOffsets([1, 2, 3, 4, 5, 6]), [6, 5, 4, 3]);
    assert.equal(parseSchedule(JSON.stringify({ quickTimes: ['06:00', '07:00', '08:00', '09:00'] })).quickTimes.length, 3);
  });
});

describe('resolveSchedule', () => {
  it('uses the global schedule when a service changes nothing', () => {
    const resolved = resolveSchedule({ ...GLOBAL, defaultTime: '08:00' });
    assert.deepEqual(resolved.offsets, [7, 3, 0]);
    assert.deepEqual(resolved.times, { '7': '08:00', '3': '08:00', '0': '08:00' });
  });

  it('orders a stage time as: the service stage, the service default, the global stage, the global default', () => {
    const global: ReminderSchedule = { ...GLOBAL, defaultTime: '09:00', stageTimes: { '7': '06:00', '3': '06:30' } };
    const resolved = resolveSchedule(global, { defaultTime: '10:00', stageTimes: { '0': '18:00', '3': '11:00' } });
    assert.equal(timeForStage(resolved, 0), '18:00'); // the service's own stage time
    assert.equal(timeForStage(resolved, 3), '11:00');
    assert.equal(timeForStage(resolved, 7), '10:00'); // the service default beats the global stage time
    assert.equal(timeForStage(resolveSchedule(global), 7), '06:00'); // with no override the global stage time applies
  });

  it('lets a service switch stages off or on', () => {
    assert.deepEqual(resolveSchedule(GLOBAL, { offsets: [3, 0] }).offsets, [3, 0]);
  });

  it('builds the moment a stage fires', () => {
    const at = stageFireAt('2026-06-10', 3, '13:05');
    assert.equal(at.getMonth(), 5);
    assert.equal(at.getDate(), 7);
    assert.equal(at.getHours(), 13);
    assert.equal(at.getMinutes(), 5);
  });
});

describe('stageRoles', () => {
  it('reads 7, 3, 0 as a lead, a prompt and the due reminder', () => {
    assert.deepEqual(
      stageRoles([7, 3, 0]).map((stage) => [stage.offset, stage.role, stage.next, stage.final]),
      [
        [7, 'lead', 3, 0],
        [3, 'prompt', 0, 0],
        [0, 'due', undefined, 0],
      ]
    );
  });

  it('adapts when the owner turns stages off', () => {
    assert.deepEqual(stageRoles([3, 0]).map((stage) => stage.role), ['prompt', 'due']);
    assert.deepEqual(stageRoles([0]).map((stage) => stage.role), ['due']);
    assert.deepEqual(stageRoles([14, 7, 3, 0]).map((stage) => stage.role), ['lead', 'lead', 'prompt', 'due']);
    assert.deepEqual(stageRoles([7, 3]).map((stage) => stage.role), ['prompt', 'due']);
    assert.deepEqual(stageRoles([]), []);
  });

  it('summarises the days', () => {
    assert.equal(summarizeOffsets([7, 3, 0]), '7d · 3d · Day of');
  });
});

describe('per-service overrides', () => {
  it('stores nothing when the draft matches the global schedule', () => {
    assert.equal(diffOverride(GLOBAL, draftFromOverride(GLOBAL, undefined)), undefined);
  });

  it('stores only what changed', () => {
    const draft = { ...draftFromOverride(GLOBAL), offsets: [3, 0], stageTimes: { '0': '13:00' } };
    assert.deepEqual(diffOverride(GLOBAL, draft), { offsets: [3, 0], stageTimes: { '0': '13:00' } });
  });

  it('resolves to the times the draft shows, even when the service default moves', () => {
    const global: ReminderSchedule = { ...GLOBAL, stageTimes: { '7': '06:00' } };
    const draft = { ...draftFromOverride(global), defaultTime: '10:00', stageTimes: { '7': '06:00' } };
    const override = diffOverride(global, draft);
    const resolved = resolveSchedule(global, override);
    assert.equal(timeForStage(resolved, 7), '06:00');
    assert.equal(timeForStage(resolved, 3), '10:00');
    assert.equal(timeForStage(resolved, 0), '10:00');
  });

  it('keeps a snooze that is waiting', () => {
    const draft = draftFromOverride(GLOBAL);
    assert.deepEqual(diffOverride(GLOBAL, draft, { snoozeUntil: 5 }), { snoozeUntil: 5 });
  });

  it('drops damaged saved overrides', () => {
    const overrides = parseOverrides(JSON.stringify({ a: { offsets: [3, 0] }, b: 'nope', c: { defaultTime: 'x' }, d: null }));
    assert.deepEqual(overrides, { a: { offsets: [3, 0] } });
  });
});
