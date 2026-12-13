import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  SYNC_INTERVAL_MS,
  SYNC_MAX_BACKOFF_MS,
  describeSync,
  getSyncState,
  nextSyncDelay,
  setSyncState,
  subscribeSyncState,
} from './syncStatus';

describe('sync loop timing', () => {
  it('waits the normal interval when things are fine, then backs off and stops growing', () => {
    assert.equal(nextSyncDelay(0), SYNC_INTERVAL_MS);
    assert.equal(nextSyncDelay(1), SYNC_INTERVAL_MS * 2);
    assert.equal(nextSyncDelay(2), SYNC_INTERVAL_MS * 4);
    assert.equal(nextSyncDelay(30), SYNC_MAX_BACKOFF_MS);
  });
});

describe('sync status', () => {
  it('describes each phase in plain words', () => {
    const base = { lastSyncedAt: null, message: null };
    assert.match(describeSync({ ...base, phase: 'disabled' }, 0), /off/);
    assert.match(describeSync({ ...base, phase: 'offline' }, 0), /offline/i);
    assert.match(describeSync({ ...base, phase: 'error', message: 'boom' }, 0), /boom/);
    assert.equal(describeSync({ ...base, phase: 'idle' }, 0), 'Waiting to sync.');
    const synced = (ago: number) => describeSync({ phase: 'synced', lastSyncedAt: 1_000_000, message: null }, 1_000_000 + ago);
    assert.equal(synced(10_000), 'Synced just now.');
    assert.equal(synced(5 * 60_000), 'Synced 5 minutes ago.');
    assert.equal(synced(60_000), 'Synced 1 minute ago.');
    assert.equal(synced(3 * 3_600_000), 'Synced 3 hours ago.');
  });

  it('tells listeners about real changes only, and stops after unsubscribe', () => {
    let calls = 0;
    const unsubscribe = subscribeSyncState(() => (calls += 1));
    setSyncState({ phase: 'syncing', message: null });
    setSyncState({ phase: 'syncing', message: null });
    assert.equal(calls, 1);
    assert.equal(getSyncState().phase, 'syncing');
    unsubscribe();
    setSyncState({ phase: 'synced' });
    assert.equal(calls, 1);
  });
});
