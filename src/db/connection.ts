import type { SQLiteDatabase } from 'expo-sqlite';

import { errorMessage } from '@/lib/errorMessage';
import { retry } from '@/lib/retry';
import { withTimeout } from '@/lib/withTimeout';

/**
 * How long SQLite waits for another connection to release a lock before failing with "database is locked".
 * Kept under the 15s native-call ceiling in `withTimeout`.
 */
export const BUSY_TIMEOUT_MS = 8_000;

/** True for SQLite's transient lock errors, which clear on their own once the other connection lets go. */
export function isDatabaseBusy(error: unknown): boolean {
  const message = errorMessage(error);
  return /database is locked|database table is locked|SQLITE_BUSY|SQLITE_LOCKED/i.test(message);
}

/** Retries a database step through brief lock contention (for example a connection left over from a reload). */
export function retryWhileBusy<T>(task: () => Promise<T>): Promise<T> {
  return retry(task, { attempts: 4, delayMs: 400, backoff: 2, shouldRetry: isDatabaseBusy });
}

/**
 * Per-connection setup. The busy timeout goes first so every later statement waits for a lock instead
 * of failing at once. WAL is a property of the database file, so it is only switched on when it is not
 * already on: changing journal mode needs an exclusive lock, which a second live connection (a dev reload
 * leaves one behind) can block.
 */
/** Web SQLite keeps every file in a six-slot pool. WAL needs extra files that pool cannot hold. */
function usesRollbackJournal(): boolean {
  return typeof document !== 'undefined';
}

export async function prepareConnection(db: SQLiteDatabase): Promise<void> {
  await withTimeout(() => db.execAsync(`PRAGMA busy_timeout = ${BUSY_TIMEOUT_MS};`), 'db.busy-timeout');

  if (!usesRollbackJournal()) {
    await retryWhileBusy(async () => {
      const mode = await withTimeout(
        () => db.getFirstAsync<{ journal_mode: string }>('PRAGMA journal_mode'),
        'db.read-journal-mode'
      );
      if (mode?.journal_mode?.toLowerCase() !== 'wal') {
        await withTimeout(() => db.execAsync('PRAGMA journal_mode = WAL;'), 'db.enable-wal');
      }
    });
  }

  // Foreign keys are OFF by default in SQLite and the setting is per connection.
  await withTimeout(() => db.execAsync('PRAGMA foreign_keys = ON;'), 'db.foreign-keys');
}

/**
 * Applies every migration after the stored `user_version`, each in its own transaction.
 * Migration `i` upgrades `user_version` i to i + 1. Throws if the database is newer than the app.
 *
 * Foreign keys are switched off around each migration, which SQLite requires to rebuild a table that other
 * tables point at (dropping it would otherwise cascade-delete its children). The migration runs in a
 * transaction and `foreign_key_check` runs before it commits, so a migration that leaves a dangling
 * reference is rolled back instead of saved. Foreign keys are back on afterwards.
 */
export async function runMigrations(db: SQLiteDatabase, migrations: readonly string[]): Promise<void> {
  const row = await withTimeout(
    () => db.getFirstAsync<{ user_version: number }>('PRAGMA user_version'),
    'db.read-user-version'
  );
  const current = row?.user_version ?? 0;

  if (current > migrations.length) {
    throw new Error(
      `Database schema v${current} is newer than this app supports (v${migrations.length}). Update Regista.`
    );
  }

  for (let version = current; version < migrations.length; version++) {
    const sql = migrations[version];
    // The pragma is a no-op inside a transaction, so it has to be set before one begins.
    await withTimeout(() => db.execAsync('PRAGMA foreign_keys = OFF;'), 'db.foreign-keys-off');
    try {
      await retryWhileBusy(() =>
        withTimeout(
          () =>
            db.withTransactionAsync(async () => {
              await db.execAsync(sql);
              const violations = await db.getAllAsync('PRAGMA foreign_key_check');
              if (violations.length > 0) {
                throw new Error(`Migration v${version + 1} left ${violations.length} broken references.`);
              }
              await db.execAsync(`PRAGMA user_version = ${version + 1}`);
            }),
          `db.migrate-v${version + 1}`
        )
      );
    } finally {
      await withTimeout(() => db.execAsync('PRAGMA foreign_keys = ON;'), 'db.foreign-keys-on');
    }
  }
}
