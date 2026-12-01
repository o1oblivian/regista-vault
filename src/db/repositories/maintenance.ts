import type { SQLiteDatabase } from 'expo-sqlite';

import { addDaysIso, todayIso } from '@/lib/dates';
import { createId } from '@/lib/ids';
import { toCents } from '@/lib/money';
import type { MaintenanceItem, MaintenanceRecord } from '@/types/asset';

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
  const rows = await dbAll<MaintenanceItemRow>(db, `${ITEM_SELECT} ${ITEM_ORDER}`);
  const today = todayIso();
  return rows.map((row) => rowToMaintenanceItem(row, today));
}

export async function getMaintenanceItem(db: SQLiteDatabase, id: string): Promise<MaintenanceItem | null> {
  const row = await dbFirst<MaintenanceItemRow>(db, `${ITEM_SELECT} WHERE m.id = ?`, [id]);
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
