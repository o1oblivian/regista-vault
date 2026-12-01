import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { SQLiteDatabase } from 'expo-sqlite';

import { retry } from '@/lib/retry';

import { isDatabaseBusy, prepareConnection, runMigrations } from './connection';

interface FakeOptions {
  journalMode?: string;
  userVersion?: number;
  /** Lock errors thrown by the first N calls to `execAsync` that contain this text. */
  lockFirst?: { match: string; times: number };
}

/** A minimal stand-in for the parts of SQLiteDatabase the connection code touches, recording every statement. */
function fakeDb(options: FakeOptions = {}) {
  const statements: string[] = [];
  let lockedLeft = options.lockFirst?.times ?? 0;

  const db = {
    async execAsync(sql: string) {
      statements.push(sql);
      if (options.lockFirst && sql.includes(options.lockFirst.match) && lockedLeft > 0) {
        lockedLeft -= 1;
        throw new Error("Call to function 'NativeDatabase.execAsync' has been rejected. database is locked");
      }
    },
    async getFirstAsync(sql: string) {
      statements.push(sql);
      if (sql.includes('journal_mode')) return { journal_mode: options.journalMode ?? 'delete' };
      if (sql.includes('user_version')) return { user_version: options.userVersion ?? 0 };
      return null;
    },
    async getAllAsync(sql: string) {
      statements.push(sql);
      return [];
    },
    async withTransactionAsync(task: () => Promise<void>) {
      statements.push('BEGIN');
      await task();
      statements.push('COMMIT');
    },
  };

  return { db: db as unknown as SQLiteDatabase, statements };
}

describe('isDatabaseBusy', () => {
  it('recognises SQLite lock errors and nothing else', () => {
    assert.equal(isDatabaseBusy(new Error('database is locked')), true);
    assert.equal(isDatabaseBusy(new Error('SQLITE_BUSY: database is busy')), true);
    assert.equal(isDatabaseBusy(new Error('no such table: assets')), false);
    assert.equal(isDatabaseBusy('database is locked'), true);
  });
});

describe('prepareConnection', () => {
  it('sets the busy timeout before anything else', async () => {
    const { db, statements } = fakeDb();
    await prepareConnection(db);
    assert.match(statements[0], /busy_timeout/);
  });

  it('turns WAL on when the database is not in WAL mode', async () => {
    const { db, statements } = fakeDb({ journalMode: 'delete' });
    await prepareConnection(db);
    assert.ok(statements.includes('PRAGMA journal_mode = WAL;'));
  });

  it('does not touch the journal mode when WAL is already on, avoiding the exclusive lock', async () => {
    const { db, statements } = fakeDb({ journalMode: 'wal' });
    await prepareConnection(db);
    assert.ok(!statements.includes('PRAGMA journal_mode = WAL;'));
    assert.ok(statements.includes('PRAGMA foreign_keys = ON;'));
  });

  it('waits out a temporary lock instead of failing startup', async () => {
    const { db, statements } = fakeDb({ lockFirst: { match: 'journal_mode = WAL', times: 2 } });
    await prepareConnection(db);
    assert.equal(statements.filter((sql) => sql === 'PRAGMA journal_mode = WAL;').length, 3);
  });
});

describe('runMigrations', () => {
  it('applies only the migrations after the stored version, each in a transaction', async () => {
    const { db, statements } = fakeDb({ userVersion: 1 });
    await runMigrations(db, ['CREATE a;', 'CREATE b;', 'CREATE c;']);
    assert.ok(!statements.includes('CREATE a;'));
    assert.ok(statements.includes('CREATE b;'));
    assert.ok(statements.includes('CREATE c;'));
    assert.ok(statements.includes('PRAGMA user_version = 3'));
    assert.equal(statements.filter((sql) => sql === 'BEGIN').length, 2);
  });

  it('does nothing when the database is current', async () => {
    const { db, statements } = fakeDb({ userVersion: 2 });
    await runMigrations(db, ['CREATE a;', 'CREATE b;']);
    assert.ok(!statements.includes('BEGIN'));
  });

  it('refuses a database from a newer app version', async () => {
    const { db } = fakeDb({ userVersion: 9 });
    await assert.rejects(() => runMigrations(db, ['CREATE a;']), /newer than this app supports/);
  });
});

describe('retry', () => {
  const fast = { attempts: 3, delayMs: 1, backoff: 1 };

  it('returns the first success', async () => {
    let calls = 0;
    const value = await retry(async () => (++calls < 3 ? Promise.reject(new Error('busy')) : 'ok'), {
      ...fast,
      shouldRetry: () => true,
    });
    assert.equal(value, 'ok');
    assert.equal(calls, 3);
  });

  it('gives up after the last attempt and rethrows the original error', async () => {
    let calls = 0;
    const failure = new Error('still busy');
    await assert.rejects(
      () =>
        retry(async () => {
          calls++;
          throw failure;
        }, { ...fast, shouldRetry: () => true }),
      (error) => error === failure
    );
    assert.equal(calls, 3);
  });

  it('does not retry errors it was told to ignore', async () => {
    let calls = 0;
    await assert.rejects(() =>
      retry(async () => {
        calls++;
        throw new Error('syntax error');
      }, { ...fast, shouldRetry: () => false })
    );
    assert.equal(calls, 1);
  });
});
