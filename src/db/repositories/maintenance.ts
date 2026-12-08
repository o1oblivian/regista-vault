import type { SQLiteDatabase } from 'expo-sqlite';

import { addDaysIso, todayIso } from '@/lib/dates';
import { createId } from '@/lib/ids';
import { toCents } from '@/lib/money';
import type { MaintenanceItem, MaintenanceRecord } from '@/types/asset';

import { assetVisible } from '../accountScope';
import { rowToMaintenance, rowToMaintenanceItem } from '../mappers';
import { dbAll, dbFirst, dbRun, dbTransaction } from '../query';
import type { MaintenanceItemRow, MaintenanceRow } from '../rows';

export const ROUTINE_SERVICE_TITLE = 'Routine service';

const ITEM_SELECT = `
  SELECT m.*, a.name AS asset_name, a.photo_uri AS asset_photo_uri
  FROM maintenance_records m
  JOIN assets a ON a.id = m.asset_id AND a.deleted_at IS NULL`;

/** Pending items soonest-first, then completed items newest-first. */
const ITEM_ORDER = `
  ORDER BY (m.completed_date IS NOT NULL),
           CASE WHEN m.completed_date IS NULL THEN m.due_date END ASC,
           m.completed_date DESC`;

export async function listMaintenance(db: SQLiteDatabase): Promise<MaintenanceItem[]> {
  const rows = await dbAll<MaintenanceItemRow>(db, `${ITEM_SELECT} WHERE ${assetVisible('a')} ${ITEM_ORDER}`);
  const today = todayIso();
  return rows.map((row) => rowToMaintenanceItem(row, today));
}

export async function getMaintenanceItem(db: SQLiteDatabase, id: string): Promise<MaintenanceItem | null> {
  const row = await dbFirst<MaintenanceItemRow>(db, `${ITEM_SELECT} WHERE m.id = ? AND ${assetVisible('a')}`, [id]);
  return row ? rowToMaintenanceItem(row, todayIso()) : null;
}

export async function listAssetMaintenance(db: SQLiteDatabase, assetId: string): Promise<MaintenanceRecord[]> {
  const rows = await dbAll<MaintenanceRow>(
    db,
    `SELECT * FROM maintenance_records WHERE asset_id = ?
     ORDER BY (completed_date IS NOT NULL), due_date DESC`,
    [assetId]
  );
  const today = todayIso();
  return rows.map((row) => rowToMaintenance(row, today));
}

/** The date of the most recent completed service, calibration or other work for each item that has any. */
export async function lastServiceDates(db: SQLiteDatabase, assetIds: readonly string[]): Promise<Map<string, string>> {
  const found = new Map<string, string>();
  if (assetIds.length === 0) return found;
  // Chunked so a large selection stays under SQLite's bound-variable limit.
  for (let start = 0; start < assetIds.length; start += 400) {
    const chunk = assetIds.slice(start, start + 400);
    const rows = await dbAll<{ asset_id: string; last: string }>(
      db,
      `SELECT asset_id, MAX(completed_date) AS last FROM maintenance_records
       WHERE completed_date IS NOT NULL AND asset_id IN (${chunk.map(() => '?').join(',')})
       GROUP BY asset_id`,
      [...chunk]
    );
    for (const row of rows) found.set(row.asset_id, row.last);
  }
  return found;
}

/** Keeps `assets.next_service_date` equal to the earliest pending record. Call inside a transaction. */
export async function syncNextServiceDate(db: SQLiteDatabase, assetId: string): Promise<void> {
  await dbRun(
    db,
    `UPDATE assets SET updated_at = ?, next_service_date = (
       SELECT MIN(due_date) FROM maintenance_records WHERE asset_id = ? AND completed_date IS NULL
     ) WHERE id = ?`,
    [Date.now(), assetId, assetId]
  );
}

/**
 * Makes the asset's schedule the source of truth for its pending service:
 * moves the earliest pending record to `nextServiceDate`, creates one if none
 * exists, or removes pending records when the date is cleared. Call inside a transaction.
 */
export async function applyScheduledService(
  db: SQLiteDatabase,
  assetId: string,
  nextServiceDate: string | undefined,
  title: string = ROUTINE_SERVICE_TITLE
): Promise<void> {
  const pending = await dbFirst<{ id: string }>(
    db,
    'SELECT id FROM maintenance_records WHERE asset_id = ? AND completed_date IS NULL ORDER BY due_date LIMIT 1',
    [assetId]
  );

  if (!nextServiceDate) {
    await dbRun(db, 'DELETE FROM maintenance_records WHERE asset_id = ? AND completed_date IS NULL', [assetId]);
  } else if (pending) {
    await dbRun(db, 'UPDATE maintenance_records SET due_date = ? WHERE id = ?', [nextServiceDate, pending.id]);
  } else {
    await dbRun(
      db,
      `INSERT INTO maintenance_records (id, asset_id, title, due_date, created_at) VALUES (?, ?, ?, ?, ?)`,
      [createId('svc'), assetId, title, nextServiceDate, Date.now()]
    );
  }
  await syncNextServiceDate(db, assetId);
}

/** The kinds of work a one-tap log offers. "Calibration" and "Inspection" matter most to trades and studios. */
export const SERVICE_KINDS = ['Service', 'Calibration', 'Inspection', 'Repair'] as const;
export type ServiceKind = (typeof SERVICE_KINDS)[number];

export interface LogServiceInput {
  /** What was done. Becomes the record's title, for example "Calibration". */
  title: string;
  /** ISO date it was done. Defaults to today. */
  date?: string;
  cost?: number;
  notes?: string;
  /** Days until it is next due. Without it, the item's own service interval (if any) is used. */
  nextDueInDays?: number;
}

/**
 * Records work that has already been done, in one step, without needing a scheduled task first. It adds a completed
 * record dated `date`, then books the next one: `nextDueInDays` if given, else the item's service interval, else
 * nothing. A pending record with the same title is moved rather than duplicated, so logging a calibration twice never
 * leaves two "Calibration" reminders. All in one transaction.
 */
export async function logServiceEntry(db: SQLiteDatabase, assetId: string, input: LogServiceInput): Promise<void> {
  const title = input.title.trim();
  if (title === '') throw new Error('Say what was done.');
  const date = input.date ?? todayIso();

  await dbTransaction(db, async () => {
    const asset = await dbFirst<{ id: string; interval_days: number | null }>(
      db,
      'SELECT id, maintenance_interval_days AS interval_days FROM assets WHERE id = ? AND deleted_at IS NULL',
      [assetId]
    );
    if (!asset) throw new Error('Item not found.');

    await dbRun(
      db,
      `INSERT INTO maintenance_records (id, asset_id, title, due_date, completed_date, cost_cents, notes, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        createId('svc'),
        assetId,
        title,
        date,
        date,
        input.cost === undefined ? null : toCents(input.cost),
        input.notes?.trim() || null,
        Date.now(),
      ]
    );

    const explicit = input.nextDueInDays;
    const hasExplicit = explicit !== undefined && Number.isFinite(explicit) && explicit >= 0 && explicit <= 3650;
    const span = hasExplicit ? Math.round(explicit) : asset.interval_days;
    // Zero is a real booking: next due today. An empty interval still books nothing.
    if (span !== null && (hasExplicit || span > 0)) {
      const next = addDaysIso(date, span);
      const same = await dbFirst<{ id: string }>(
        db,
        'SELECT id FROM maintenance_records WHERE asset_id = ? AND title = ? AND completed_date IS NULL LIMIT 1',
        [assetId, title]
      );
      if (same) await dbRun(db, 'UPDATE maintenance_records SET due_date = ? WHERE id = ?', [next, same.id]);
      else {
        await dbRun(
          db,
          'INSERT INTO maintenance_records (id, asset_id, title, due_date, created_at) VALUES (?, ?, ?, ?, ?)',
          [createId('svc'), assetId, title, next, Date.now()]
        );
      }
    }
    await syncNextServiceDate(db, assetId);
  });
}

export interface CompleteMaintenanceInput {
  cost?: number;
  notes?: string;
}

/**
 * Marks a record done today and, when the asset has a service interval, rolls
 * the schedule forward by creating the next pending record. All in one transaction,
 * so every screen watching these tables sees a consistent result.
 */
export async function completeMaintenance(
  db: SQLiteDatabase,
  recordId: string,
  { cost, notes }: CompleteMaintenanceInput
): Promise<void> {
  await dbTransaction(db, async () => {
    const record = await dbFirst<MaintenanceRow & { interval_days: number | null }>(
      db,
      `SELECT m.*, a.maintenance_interval_days AS interval_days
       FROM maintenance_records m JOIN assets a ON a.id = m.asset_id WHERE m.id = ?`,
      [recordId]
    );
    if (!record) throw new Error('Maintenance record not found.');
    if (record.completed_date !== null) throw new Error('This service is already completed.');

    const today = todayIso();
    await dbRun(
      db,
      'UPDATE maintenance_records SET completed_date = ?, cost_cents = ?, notes = ? WHERE id = ?',
      [today, cost === undefined ? null : toCents(cost), notes?.trim() || null, recordId]
    );

    if (record.interval_days !== null) {
      await dbRun(
        db,
        `INSERT INTO maintenance_records (id, asset_id, title, due_date, created_at) VALUES (?, ?, ?, ?, ?)`,
        [createId('svc'), record.asset_id, record.title, addDaysIso(today, record.interval_days), Date.now()]
      );
    }
    await syncNextServiceDate(db, record.asset_id);
  });
}
