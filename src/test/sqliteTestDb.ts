import { DatabaseSync } from 'node:sqlite';

import type { SQLiteDatabase } from 'expo-sqlite';

/**
 * A real in-memory SQLite database behind the small slice of the expo-sqlite API that the connection and
 * migration code uses. It lets tests run the shipped migrations against actual SQL, not a mock.
 */
export interface TestDb {
  /** Typed as expo-sqlite's database so it can be passed to production code. */
  db: SQLiteDatabase;
  /** The underlying connection, for direct assertions. */
  raw: DatabaseSync;
}

export function createTestDb(): TestDb {
  const raw = new DatabaseSync(':memory:');
  raw.exec('PRAGMA foreign_keys = ON;');

  const db = {
    async execAsync(sql: string) {
      raw.exec(sql);
    },
    async getFirstAsync(sql: string, params: unknown[] = []) {
      return raw.prepare(sql).get(...(params as never[])) ?? null;
    },
    async getAllAsync(sql: string, params: unknown[] = []) {
      return raw.prepare(sql).all(...(params as never[]));
    },
    async runAsync(sql: string, params: unknown[] = []) {
      const result = raw.prepare(sql).run(...(params as never[]));
      return { changes: Number(result.changes), lastInsertRowId: Number(result.lastInsertRowid) };
    },
    async withTransactionAsync(task: () => Promise<void>) {
      raw.exec('BEGIN');
      try {
        await task();
        raw.exec('COMMIT');
      } catch (error) {
        raw.exec('ROLLBACK');
        throw error;
      }
    },
  };

  return { db: db as unknown as SQLiteDatabase, raw };
}
