import type { SQLiteDatabase } from 'expo-sqlite';

import { dbAll, dbFirst, dbRun, dbTransaction, getSchemaVersion } from '@/db/query';
import { isSampleId } from '@/domain/assets/sampleItems';
import { normalizeCategory } from '@/features/assets/legacyCategory';

/**
 * The cloud backup format: every item, its photos, service record and document row as plain JSON, with media
 * files referred to by a portable name. Category, warranty dates and custom specs travel on the item row.
 * This file has no file-system or network code so it can be tested against a real database.
 * Uploading and downloading lives in `backupService.ts`. Images are compressed there; this file only names them.
 */
export const SNAPSHOT_FORMAT = 2;

/** Format 1 backups were written before item photos were included. They still restore. */
const LEGACY_FORMAT = 1;

/** Insert order matters: children point at parents. */
export const SNAPSHOT_TABLES = ['assets', 'maintenance_records', 'documents', 'asset_photos'] as const;
export type SnapshotTable = (typeof SNAPSHOT_TABLES)[number];

/** The columns that hold a path to a stored file that is backed up with the item. */
const MEDIA_COLUMNS: Readonly<Record<SnapshotTable, readonly string[]>> = {
  assets: ['photo_uri', 'receipt_uri'],
  maintenance_records: [],
  documents: ['file_uri'],
  asset_photos: ['uri'],
};

/** Where each table keeps its parent, so a row whose parent is gone is not restored. */
const PARENT_COLUMN: Readonly<Partial<Record<SnapshotTable, string>>> = {
  maintenance_records: 'asset_id',
  documents: 'asset_id',
  asset_photos: 'asset_id',
};

type Row = Record<string, unknown>;

export interface Snapshot {
  format: number;
  /** The database schema version the rows were written under. */
  schemaVersion: number;
  createdAt: number;
  tables: Record<SnapshotTable, Row[]>;
}

export interface RestoreSummary {
  added: number;
  updated: number;
  /** Rows left alone: newer on this phone, deleted on this phone, or missing their item. */
  skipped: number;
}

export class SnapshotError extends Error {}

const MEDIA_PATH = /\/gearos\/(photos|receipts|documents)\/([^/?#]+)$/;
const PORTABLE = /^media:\/\/(photos|receipts|documents)\/([^/?#]+)$/;
const IMAGE_EXTENSION = /^(jpe?g|png|heic|heif|webp|gif|bmp)$/i;

/**
 * Photos of an item, a receipt or a warranty card are stored in the cloud as JPEG.
 * PDFs and other papers keep their name.
 */
export function cloudMediaName(file: string): string {
  const dot = file.lastIndexOf('.');
  if (dot <= 0) return file;
  const ext = file.slice(dot + 1);
  if (!IMAGE_EXTENSION.test(ext)) return file;
  return `${file.slice(0, dot)}.jpg`;
}

/** Points each backed-up file at the name that was actually uploaded. */
export function withCloudMediaNames(snapshot: Snapshot, names: ReadonlyMap<string, string>): Snapshot {
  const tables = {} as Snapshot['tables'];
  for (const table of SNAPSHOT_TABLES) {
    tables[table] = snapshot.tables[table].map((row) => {
      const copy: Row = { ...row };
      for (const column of MEDIA_COLUMNS[table]) {
        const value = copy[column];
        if (typeof value === 'string' && names.has(value)) copy[column] = names.get(value);
      }
      return copy;
    });
  }
  return { ...snapshot, tables };
}

/** `file:///…/gearos/photos/m_1.jpg` becomes `media://photos/m_1.jpg`. Anything else (web URLs) is unchanged. */
export function toPortableUri(uri: string): string {
  if (!uri.startsWith('file://')) return uri;
  const match = MEDIA_PATH.exec(uri);
  return match ? `media://${match[1]}/${match[2]}` : uri;
}

export function parsePortableUri(uri: string): { folder: string; file: string } | null {
  const match = PORTABLE.exec(uri);
  return match ? { folder: match[1] as string, file: match[2] as string } : null;
}

/** Every distinct media file the snapshot refers to, as portable names. */
export function portableMediaRefs(snapshot: Snapshot): string[] {
  const refs = new Set<string>();
  for (const table of SNAPSHOT_TABLES) {
    for (const row of snapshot.tables[table]) {
      for (const column of MEDIA_COLUMNS[table]) {
        const value = row[column];
        if (typeof value === 'string' && parsePortableUri(value)) refs.add(value);
      }
    }
  }
  return [...refs];
}

/** A sample item, or a record that belongs to one. Samples are not the owner's data, so no backup holds them. */
function isSampleRow(table: SnapshotTable, row: Row): boolean {
  const owner = table === 'assets' ? row.id : row[PARENT_COLUMN[table] ?? ''];
  return typeof owner === 'string' && isSampleId(owner);
}

export async function readSnapshot(db: SQLiteDatabase, now: number = Date.now()): Promise<Snapshot> {
  const tables = {} as Record<SnapshotTable, Row[]>;
  for (const table of SNAPSHOT_TABLES) {
    const rows = (await dbAll<Row>(db, `SELECT * FROM ${table}`)).filter((row) => !isSampleRow(table, row));
    tables[table] = rows.map((row) => {
      const copy: Row = { ...row };
      for (const column of MEDIA_COLUMNS[table]) {
        const value = copy[column];
        if (typeof value === 'string') copy[column] = toPortableUri(value);
      }
      return copy;
    });
  }
  return { format: SNAPSHOT_FORMAT, schemaVersion: await getSchemaVersion(db), createdAt: now, tables };
}

/** Throws a plain-English error when `value` is not something this app wrote. */
export function parseSnapshot(value: unknown): Snapshot {
  const candidate = value as Partial<Snapshot> | null;
  if (
    !candidate ||
    typeof candidate !== 'object' ||
    (candidate.format !== LEGACY_FORMAT && candidate.format !== SNAPSHOT_FORMAT) ||
    !candidate.tables
  ) {
    throw new SnapshotError('That backup is not in a format this version of Regista can read.');
  }
  const tables = { ...candidate.tables } as Snapshot['tables'];
  for (const table of SNAPSHOT_TABLES) {
    if (Array.isArray(tables[table])) continue;
    // Format 1 has no extra-photo table. An empty list restores nothing and deletes nothing.
    if (table === 'asset_photos' && candidate.format === LEGACY_FORMAT) {
      tables.asset_photos = [];
      continue;
    }
    throw new SnapshotError('That backup is incomplete.');
  }
  return {
    format: candidate.format,
    schemaVersion: typeof candidate.schemaVersion === 'number' ? candidate.schemaVersion : 0,
    createdAt: typeof candidate.createdAt === 'number' ? candidate.createdAt : 0,
    tables,
  };
}

function quoteColumn(column: string): string {
  return `"${column.replace(/"/g, '""')}"`;
}

/**
 * Merges a snapshot into the database, never deleting anything:
 * - a row missing here is added;
 * - a row that exists here is replaced only when the backup's copy is newer;
 * - a row deleted on this phone stays deleted;
 * - a row whose item no longer exists here is skipped.
 * `resolveUri` turns a portable media name into the file path on this phone.
 */
export async function applySnapshot(
  db: SQLiteDatabase,
  snapshot: Snapshot,
  resolveUri: (portableUri: string) => string
): Promise<RestoreSummary> {
  const localVersion = await getSchemaVersion(db);
  if (snapshot.schemaVersion > localVersion) {
    throw new SnapshotError('That backup was made by a newer version of Regista. Update the app, then restore it.');
  }

  const summary: RestoreSummary = { added: 0, updated: 0, skipped: 0 };

  await dbTransaction(db, async () => {
    for (const table of SNAPSHOT_TABLES) {
      const localColumns = new Set(
        (await dbAll<{ name: string }>(db, `PRAGMA table_info(${table})`)).map((column) => column.name)
      );
      const parentColumn = PARENT_COLUMN[table];

      for (const source of snapshot.tables[table]) {
        const id = source.id;
        if (typeof id !== 'string' || isSampleRow(table, source)) {
          summary.skipped += 1;
          continue;
        }

        const tombstone = await dbFirst(db, 'SELECT 1 AS x FROM deleted_records WHERE table_name = ? AND record_id = ?', [
          table,
          id,
        ]);
        if (tombstone) {
          summary.skipped += 1;
          continue;
        }

        const parent = parentColumn ? source[parentColumn] : null;
        if (typeof parent === 'string') {
          const found = await dbFirst(db, 'SELECT 1 AS x FROM assets WHERE id = ?', [parent]);
          if (!found) {
            summary.skipped += 1;
            continue;
          }
        }

        const existing = await dbFirst<{ updated: number }>(
          db,
          `SELECT ${localColumns.has('updated_at') ? 'updated_at' : 'created_at'} AS updated FROM ${table} WHERE id = ?`,
          [id]
        );
        const incomingStamp = Number(source.updated_at ?? source.created_at ?? 0);
        if (existing && incomingStamp <= Number(existing.updated)) {
          summary.skipped += 1;
          continue;
        }

        const row: Row = { ...source };
        // Backups made before v17 carry the label as tax_class.
        if (table === 'assets' && row.filed_as == null && typeof row.tax_class === 'string') row.filed_as = row.tax_class;
        // Format 1 cleared every cover photo. Keep the one already on this phone, and leave a new row without one.
        if (table === 'assets' && snapshot.format < SNAPSHOT_FORMAT) {
          const local = existing ? await dbFirst<{ photo_uri: string }>(db, 'SELECT photo_uri FROM assets WHERE id = ?', [id]) : null;
          row.photo_uri = local?.photo_uri ?? '';
        }
        // Backups made before the nine categories hold electronics, tools or bags.
        if (table === 'assets') row.category = normalizeCategory(row.category, row.item_type as string | undefined) ?? 'tech';
        for (const column of MEDIA_COLUMNS[table]) {
          const value = row[column];
          if (typeof value === 'string' && parsePortableUri(value)) row[column] = resolveUri(value);
        }

        // Only columns this version of the app knows; the column names come from the database, not the file.
        const columns = Object.keys(row).filter((column) => localColumns.has(column));
        const updates = columns.filter((column) => column !== 'id');
        await dbRun(
          db,
          `INSERT INTO ${table} (${columns.map(quoteColumn).join(', ')})
           VALUES (${columns.map(() => '?').join(', ')})
           ON CONFLICT(id) DO UPDATE SET ${updates.map((column) => `${quoteColumn(column)} = excluded.${quoteColumn(column)}`).join(', ')}`,
          columns.map((column) => (row[column] ?? null) as string | number | null)
        );
        if (existing) summary.updated += 1;
        else summary.added += 1;
      }
    }
  });

  return summary;
}
