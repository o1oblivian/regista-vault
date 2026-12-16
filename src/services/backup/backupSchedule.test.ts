import assert from 'node:assert/strict';
import { mock, describe, it } from 'node:test';

import { BACKUP_DEBOUNCE_MS, createBackupScheduler } from './backupSchedule';

describe('automatic backup scheduling', () => {
  it('waits until edits pause, then backs up once', async () => {
    const timers = mock.timers;
    timers.enable({ apis: ['setTimeout'] });
    const users: string[] = [];
    const scheduler = createBackupScheduler(async (userId) => {
      users.push(userId);
    });
    try {
      scheduler.push('account');
      scheduler.push('account');
      timers.tick(BACKUP_DEBOUNCE_MS - 1);
      assert.deepEqual(users, []);
      timers.tick(1);
      await Promise.resolve();
      assert.deepEqual(users, ['account']);
    } finally {
      scheduler.cancel();
      timers.reset();
    }
  });

  it('runs again when something changes during a backup', async () => {
    const timers = mock.timers;
    timers.enable({ apis: ['setTimeout'] });
    let release: (() => void) | undefined;
    const users: string[] = [];
    const scheduler = createBackupScheduler(async (userId) => {
      users.push(userId);
      if (users.length === 1) await new Promise<void>((resolve) => { release = resolve; });
    });
    try {
      scheduler.push('account');
      timers.tick(BACKUP_DEBOUNCE_MS);
      await Promise.resolve();
      scheduler.push('account');
      release?.();
      await Promise.resolve();
      await Promise.resolve();
      timers.tick(BACKUP_DEBOUNCE_MS);
      await Promise.resolve();
      assert.deepEqual(users, ['account', 'account']);
    } finally {
      release?.();
      scheduler.cancel();
      timers.reset();
    }
  });
});
