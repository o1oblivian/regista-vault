import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { DEFAULT_SCHEDULE } from '@/domain/reminders/reminderSchedule';

import {
  ensureRemindersOn,
  reminderWhenText,
  serviceReminderMessage,
  upcomingServiceReminders,
  type ReadinessDeps,
} from './reminderReadiness';

function deps(overrides: Partial<ReadinessDeps> = {}) {
  const calls: string[] = [];
  const base: ReadinessDeps = {
    supported: () => true,
    requestPermission: async () => {
      calls.push('request');
      return true;
    },
    isEnabled: async () => {
      calls.push('isEnabled');
      return false;
    },
    enable: async () => {
      calls.push('enable');
    },
  };
  return { calls, deps: { ...base, ...overrides } };
}

describe('ensureRemindersOn', () => {
  it('asks for permission and switches reminders on when they were off', async () => {
    const { calls, deps: d } = deps();
    assert.equal(await ensureRemindersOn(d), 'turned-on');
    assert.deepEqual(calls, ['request', 'isEnabled', 'enable']);
  });

  it('leaves reminders alone when they are already on', async () => {
    const { calls, deps: d } = deps({ isEnabled: async () => true });
    assert.equal(await ensureRemindersOn(d), 'on');
    assert.deepEqual(calls, ['request']);
  });

  it('does not switch anything on when notifications are refused', async () => {
    const { calls, deps: d } = deps({ requestPermission: async () => false });
    assert.equal(await ensureRemindersOn(d), 'denied');
    assert.deepEqual(calls, []);
  });

  it('asks nothing of a build with no notification support', async () => {
    const { calls, deps: d } = deps({ supported: () => false });
    assert.equal(await ensureRemindersOn(d), 'unsupported');
    assert.deepEqual(calls, []);
  });

  it('reports a failure instead of throwing', async () => {
    const { deps: d } = deps({
      requestPermission: async () => {
        throw new Error('native module timed out');
      },
    });
    assert.equal(await ensureRemindersOn(d), 'failed');
    const second = deps({
      enable: async () => {
        throw new Error('disk full');
      },
    });
    assert.equal(await ensureRemindersOn(second.deps), 'failed');
  });
});

describe('reminderWhenText', () => {
  it('lists the stages largest first, in words', () => {
    assert.equal(reminderWhenText([7, 3, 0]), '7 days before, 3 days before and on the day');
    assert.equal(reminderWhenText([0, 3, 7]), '7 days before, 3 days before and on the day');
    assert.equal(reminderWhenText([3, 0]), '3 days before and on the day');
    assert.equal(reminderWhenText([1]), '1 day before');
    assert.equal(reminderWhenText([0]), 'on the day');
    assert.equal(reminderWhenText([]), '');
  });
});

describe('upcomingServiceReminders', () => {
  // 10 December 2026, 08:00 local. The default stages fire at 09:00.
  const now = new Date(2026, 11, 10, 8, 0, 0);

  it('has every default stage for a service a month away', () => {
    const ahead = upcomingServiceReminders('2027-01-10', DEFAULT_SCHEDULE, now);
    assert.deepEqual(ahead.map((reminder) => reminder.offset), [7, 3, 0]);
    assert.equal(ahead[0]?.at.getHours(), 9);
    assert.equal(ahead[0]?.at.getDate(), 3);
  });

  it('drops stages that have already gone by', () => {
    // Due on the 12th: the 7 day mark (the 5th) and the 3 day mark (the 9th) are behind us, only the day itself is left.
    assert.deepEqual(upcomingServiceReminders('2026-12-12', DEFAULT_SCHEDULE, now).map((reminder) => reminder.offset), [0]);
    // Due on the 13th: the 3 day mark is this morning at 09:00, still ahead of 08:00.
    assert.deepEqual(upcomingServiceReminders('2026-12-13', DEFAULT_SCHEDULE, now).map((reminder) => reminder.offset), [3, 0]);
  });

  it('keeps the day itself when it is today and the time has not come', () => {
    assert.deepEqual(upcomingServiceReminders('2026-12-10', DEFAULT_SCHEDULE, now).map((reminder) => reminder.offset), [0]);
  });

  it('has nothing for today once the reminder time has passed, and nothing for a past date', () => {
    const afternoon = new Date(2026, 11, 10, 15, 0, 0);
    assert.deepEqual(upcomingServiceReminders('2026-12-10', DEFAULT_SCHEDULE, afternoon), []);
    assert.deepEqual(upcomingServiceReminders('2026-12-01', DEFAULT_SCHEDULE, now), []);
  });

  it('uses the owner\'s own stages and time', () => {
    const own = { ...DEFAULT_SCHEDULE, offsets: [14, 1], defaultTime: '18:30' };
    const ahead = upcomingServiceReminders('2027-02-01', own, now);
    assert.deepEqual(ahead.map((reminder) => reminder.offset), [14, 1]);
    assert.equal(ahead[0]?.at.getHours(), 18);
    assert.equal(ahead[0]?.at.getMinutes(), 30);
  });
});

describe('serviceReminderMessage', () => {
  const now = new Date(2026, 11, 10, 8, 0, 0);
  const message = (readiness: Parameters<typeof serviceReminderMessage>[0]['readiness'], due = '2027-01-10') =>
    serviceReminderMessage({ due, schedule: DEFAULT_SCHEDULE, now, readiness });

  it('says when the phone will remind, from the owner\'s real schedule', () => {
    assert.match(message('on'), /First service due 10 Jan 2027\./);
    assert.match(message('on'), /You will be reminded 7 days before, 3 days before and on the day\./);
  });

  it('says reminders were switched on when they were off', () => {
    assert.match(message('turned-on'), /Reminders were off, so Regista turned them on\./);
    assert.doesNotMatch(message('on'), /turned them on/);
  });

  it('names only the reminders still to come', () => {
    assert.match(message('on', '2026-12-12'), /You will be reminded on the day\./);
  });

  it('says so when the date is too close for any reminder', () => {
    assert.match(message('on', '2026-12-09'), /too soon for a reminder to fire/);
    assert.doesNotMatch(message('on', '2026-12-09'), /You will be reminded/);
  });

  it('never promises an alert when none can fire', () => {
    for (const readiness of ['denied', 'unsupported', 'failed'] as const) {
      assert.doesNotMatch(message(readiness), /You will be reminded/, readiness);
      assert.match(message(readiness), /First service due/, readiness);
    }
    assert.match(message('denied'), /Notifications are off/);
    assert.match(message('unsupported'), /cannot show notifications/);
    assert.match(message('failed'), /could not be set up/);
  });
});
