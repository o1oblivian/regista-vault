import type { SQLiteBindParams, SQLiteDatabase } from 'expo-sqlite';

import { withTimeout } from '@/lib/with-timeout';

/**
 * Timeout-wrapped query helpers. Use these instead of calling the `db`
 * methods directly so no SQLite bridge call can hang a screen.
 * All of them resolve with plain JSON values.
 */

export type RunResult = { changes: number; lastInsertRowId: number };

export function dbAll<T>(db: SQLiteDatabase, sql: string, params: SQLiteBindParams = []): Promise<T[]> {
  return withTimeout(() => db.getAllAsync<T>(sql, params), `db.all: ${sql.slice(0, 40)}`);
}

export function dbFirst<T>(
  db: SQLiteDatabase,
  sql: string,
  params: SQLiteBindParams = []
): Promise<T | null> {
  return withTimeout(() => db.getFirstAsync<T>(sql, params), `db.first: ${sql.slice(0, 40)}`);
}

export async function dbRun(
  db: SQLiteDatabase,
  sql: string,
  params: SQLiteBindParams = []
): Promise<RunResult> {
  const { changes, lastInsertRowId } = await withTimeout(
    () => db.runAsync(sql, params),
    `db.run: ${sql.slice(0, 40)}`
  );
  return { changes, lastInsertRowId };
}

/** Runs `task` inside a transaction; rolls back if it throws or times out. */
export function dbTransaction(db: SQLiteDatabase, task: () => Promise<void>): Promise<void> {
  return withTimeout(() => db.withTransactionAsync(task), 'db.transaction');
}

export async function getSchemaVersion(db: SQLiteDatabase): Promise<number> {
  const row = await dbFirst<{ user_version: number }>(db, 'PRAGMA user_version');
  return row?.user_version ?? 0;
}
