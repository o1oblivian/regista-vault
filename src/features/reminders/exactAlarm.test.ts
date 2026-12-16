import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { reminderDelivery } from './exactAlarm';

describe('exact alarm fallback', () => {
  it('uses the alarm clock when the phone allows an exact time', () => {
    assert.equal(reminderDelivery(true), 'alarmClock');
  });

  it('keeps the reminder when Android 14 has not granted an exact alarm', () => {
    assert.equal(reminderDelivery(false), 'bestEffort');
  });
});
