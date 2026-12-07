import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { describeBackupMoment, describeBackupTime } from './backupCopy';

describe('backup time', () => {
  it('says today with a clock time', () => {
    const at = Date.parse('2026-12-07T14:25:00');
    const time = new Date(at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
    assert.equal(describeBackupTime(at, Date.parse('2026-12-07T16:00:00')), `Last backup: Today at ${time}`);
    assert.equal(describeBackupMoment(at, Date.parse('2026-12-07T16:00:00')), `Today at ${time}`);
  });

  it('says yesterday, then a date', () => {
    const at = Date.parse('2026-12-06T09:05:00');
    const time = new Date(at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
    assert.equal(describeBackupTime(at, Date.parse('2026-12-07T16:00:00')), `Last backup: Yesterday at ${time}`);
    assert.match(describeBackupTime(at, Date.parse('2026-12-09T16:00:00')), /^Last backup: 6 Dec 2026 at /);
  });
});
