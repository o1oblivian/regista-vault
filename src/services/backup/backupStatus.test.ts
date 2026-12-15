import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';

import {
  backupStatusFor,
  getBackupStatus,
  resetBackupStatus,
  setBackupStatus,
  subscribeBackupStatus,
} from './backupStatus';

describe('backup status store', () => {
  beforeEach(() => resetBackupStatus(null));

  it('tells listeners about real changes only, and stops after unsubscribe', () => {
    let calls = 0;
    const unsubscribe = subscribeBackupStatus(() => (calls += 1));
    setBackupStatus({ userId: 'a', busy: true });
    setBackupStatus({ userId: 'a', busy: true });
    assert.equal(calls, 1);
    assert.equal(getBackupStatus().busy, true);
    unsubscribe();
    setBackupStatus({ busy: false });
    assert.equal(calls, 1);
  });

  it('never shows one account the answer for another', () => {
    setBackupStatus({ userId: 'a', lastBackupAt: 1_000, problem: null });
    assert.equal(backupStatusFor(getBackupStatus(), 'a').lastBackupAt, 1_000);
    const other = backupStatusFor(getBackupStatus(), 'b');
    assert.equal(other.lastBackupAt, undefined);
    assert.equal(other.userId, 'b');
  });

  it('says there is no backup when nobody is signed in', () => {
    setBackupStatus({ userId: 'a', lastBackupAt: 1_000 });
    assert.equal(backupStatusFor(getBackupStatus(), null).lastBackupAt, null);
  });

  it('forgets everything on reset', () => {
    setBackupStatus({ userId: 'a', lastBackupAt: 1_000, problem: 'x', busy: true });
    resetBackupStatus('b');
    assert.deepEqual(getBackupStatus(), { userId: 'b', lastBackupAt: undefined, problem: null, busy: false });
  });
});
