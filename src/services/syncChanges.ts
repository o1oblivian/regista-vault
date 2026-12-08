import type { SQLiteDatabase } from 'expo-sqlite';

import { dbAll, dbFirst, dbRun, dbTransaction } from '@/db/query';

/**
 * The on-device half of workspace sync: which rows changed here, and writing rows pulled from the server.
 * It only touches SQLite, so it runs (and is tested) without a network.
 */

/** Tables that carry a `workspace_id`, in the order parents must be written before children. */
export const SYNCED_TABLES = ['assets', 'documents', 'maintenance_records'] as const;
export type SyncedTable = (typeof SYNCED_TABLES)[number];

type Row = Record<string, unknown>;

export interface TableChanges {
  created: Row[];
  updated: Row[];
  deleted: string[];
}
export type SyncChanges = Record<SyncedTable, TableChanges>;

export interface PullResult {
  changes: SyncChanges;
  /** Server time of this pull, epoch milliseconds. It becomes the next `last_pulled_at`. */
  timestamp: number;
}

export type SyncResult =
  | { status: 'synced'; pulled: number; pushed: number; at: number }
  | { status: 'offline' }
  | { status: 'unavailable'; message: string }
  | { status: 'error'; message: string };

/** Local columns that hold a path on this device. They are never sent, and a pulled row never overwrites them. */
const DEVICE_COLUMNS: Record<SyncedTable, readonly string[]> = {
  assets: ['photo_uri', 'receipt_uri'],
  documents: ['file_uri'],
  maintenance_records: [],
};

export const emptyChanges = (): SyncChanges => ({
  assets: { created: [], updated: [], deleted: [] },
  documents: { created: [], updated: [], deleted: [] },
  maintenance_records: { created: [], updated: [], deleted: [] },
});

/** The server calls the service-history table `maintenance_logs`; on this device it is `maintenance_records`. */
const REMOTE_TABLE_NAMES: Record<SyncedTable, string> = {
  assets: 'assets',
  documents: 'documents',
  maintenance_records: 'maintenance_logs',
};

/** This device's changes under the server's table names, ready for `push_workspace_changes`. */
export function toRemoteChanges(changes: SyncChanges): Record<string, TableChanges> {
  const remote: Record<string, TableChanges> = {};
  for (const table of SYNCED_TABLES) remote[REMOTE_TABLE_NAMES[table]] = changes[table];
  return remote;
}

/** The server's reply under this device's table names. Missing tables come back empty; extra ones are ignored. */
export function fromRemoteChanges(remote: unknown): SyncChanges {
  const source = (remote && typeof remote === 'object' ? remote : {}) as Record<string, Partial<TableChanges> | undefined>;
  const changes = emptyChanges();
  for (const table of SYNCED_TABLES) {
    const part = source[REMOTE_TABLE_NAMES[table]];
    changes[table] = {
      created: Array.isArray(part?.created) ? part.created : [],
      updated: Array.isArray(part?.updated) ? part.updated : [],
      deleted: Array.isArray(part?.deleted) ? part.deleted : [],
    };
  }
  return changes;
}

const cursorKey = (workspaceId: string) => `sync.last_pulled_at.${workspaceId}`;
const pushCursorKey = (workspaceId: string) => `sync.last_pushed_at.${workspaceId}`;

/** How far before a sync began the next push looks back, to cover time-stamping that rounds down to the second. */
export const PUSH_OVERLAP_MS = 2000;

/**
 * Where the next push starts, in this phone's own clock. It is kept apart from the pull cursor, which is the
 * server's clock: comparing a row's local `updated_at` with a server time would silently skip edits whenever the
 * two clocks disagree.
 */
export async function readPushCursor(db: SQLiteDatabase, workspaceId: string): Promise<number> {
  const row = await dbFirst<{ value: string }>(db, 'SELECT value FROM app_meta WHERE key = ?', [pushCursorKey(workspaceId)]);
  const value = Number(row?.value);
  return Number.isFinite(value) ? value : 0;
}

export async function writePushCursor(db: SQLiteDatabase, workspaceId: string, value: number): Promise<void> {
  await dbRun(db, 'INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)', [pushCursorKey(workspaceId), String(value)]);
}

export async function readCursor(db: SQLiteDatabase, workspaceId: string): Promise<number> {
  const row = await dbFirst<{ value: string }>(db, 'SELECT value FROM app_meta WHERE key = ?', [cursorKey(workspaceId)]);
  const value = Number(row?.value);
  return Number.isFinite(value) ? value : 0;
}

export async function writeCursor(db: SQLiteDatabase, workspaceId: string, value: number): Promise<void> {
  await dbRun(db, 'INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)', [cursorKey(workspaceId), String(value)]);
}

/** What changed on this device in the workspace since `since`: rows touched, and ids deleted. */
export async function collectLocalChanges(db: SQLiteDatabase, workspaceId: string, since: number): Promise<SyncChanges> {
  const changes = emptyChanges();
  for (const table of SYNCED_TABLES) {
    const rows = await dbAll<Row>(db, `SELECT * FROM ${table} WHERE workspace_id = ? AND updated_at > ?`, [workspaceId, since]);
    for (const row of rows) {
      for (const column of DEVICE_COLUMNS[table]) delete row[column];
      delete row.owner_id;
      (Number(row.created_at) > since ? changes[table].created : changes[table].updated).push(row);
    }
    const gone = await dbAll<{ record_id: string }>(
      db,
      `SELECT record_id FROM deleted_records WHERE table_name = ? AND deleted_at > ?
         AND record_id NOT LIKE 'demo-%' AND record_id NOT LIKE 'seed-%'`,
      [table, since]
    );
    changes[table].deleted = gone.map((row) => row.record_id);
  }
  return changes;
}

/** Writes pulled rows into SQLite. Newer-wins per row; local file paths and unknown columns are left alone. */
export async function applyPulledChanges(db: SQLiteDatabase, workspaceId: string, changes: SyncChanges): Promise<number> {
  let applied = 0;
  await dbTransaction(db, async () => {
    for (const table of SYNCED_TABLES) {
      const columns = (await dbAll<{ name: string }>(db, `PRAGMA table_info(${table})`)).map((column) => column.name);
      const device = new Set(DEVICE_COLUMNS[table]);
      for (const incoming of [...changes[table].created, ...changes[table].updated]) {
        const row: Row = { ...incoming, workspace_id: workspaceId };
        for (const column of device) row[column] = '';
        const names = columns.filter((column) => column in row);
        if (!names.includes('id') || names.length === 0) continue;
        const updatable = names.filter((column) => column !== 'id' && !device.has(column));
        await dbRun(
          db,
          `INSERT INTO ${table} (${names.join(', ')}) VALUES (${names.map(() => '?').join(', ')})
           ON CONFLICT(id) DO UPDATE SET ${updatable.map((column) => `${column} = excluded.${column}`).join(', ')}
           WHERE excluded.updated_at > ${table}.updated_at`,
          names.map((column) => row[column] as string | number | null)
        );
        applied += 1;
      }
      for (const id of changes[table].deleted) {
        await dbRun(db, `DELETE FROM ${table} WHERE id = ? AND workspace_id = ?`, [id, workspaceId]);
        applied += 1;
      }
    }
  });
  return applied;
}

