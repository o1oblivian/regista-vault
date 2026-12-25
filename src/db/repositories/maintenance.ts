import type { SQLiteDatabase } from 'expo-sqlite';

import {
  CALIBRATION_TITLE,
  INSPECTION_TITLE,
  WORK_SPEC,
  workDue,
  workEvery,
} from '@/domain/assets/workRecord';
import { DEFAULT_TIME, normalizeTime } from '@/domain/reminders/reminderSchedule';
import { addDaysIso, isValidIsoDate, todayIso } from '@/lib/dates';
import { createId } from '@/lib/ids';
import { toCents } from '@/lib/money';
import { SERVICE_KINDS, type ServiceKind } from '@/lib/workRecord';
import type { MaintenanceItem, MaintenanceRecord } from '@/types/asset';

import { assetVisible } from '../accountScope';
import { parseSpecs, rowToMaintenance, rowToMaintenanceItem } from '../mappers';
import { serializeSpecs } from './assetRow';
import { dbAll, dbFirst, dbRun, dbTransaction } from '../query';
import type { MaintenanceItemRow, MaintenanceRow } from '../rows';
import { assertVaultEditable } from './vaultAccess';

export const ROUTINE_SERVICE_TITLE = 'Routine service';

const ITEM_SELECT = `
  SELECT m.*, a.name AS asset_name, a.photo_uri AS asset_photo_uri, a.location AS asset_location,
         a.filed_as AS asset_filed_as, a.category AS asset_category, a.maintenance_interval_days AS asset_interval_days, a.specs_json AS asset_specs_json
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

/** Keeps `assets.next_service_date` and its time equal to the earliest pending record. Call inside a transaction. */
export async function syncNextServiceDate(db: SQLiteDatabase, assetId: string): Promise<void> {
  await dbRun(
    db,
    `UPDATE assets SET updated_at = ?,
       next_service_date = (
         SELECT MIN(due_date) FROM maintenance_records WHERE asset_id = ? AND completed_date IS NULL
       ),
       next_service_time = (
         SELECT due_time FROM maintenance_records
         WHERE asset_id = ? AND completed_date IS NULL
         ORDER BY due_date ASC, created_at ASC
         LIMIT 1
       )
     WHERE id = ?`,
    [Date.now(), assetId, assetId, assetId]
  );
}

/** A clock time worth storing. Anything that is not a time of day becomes 9:00 AM. */
function storedServiceTime(value: string | null | undefined): string {
  return normalizeTime(value) ?? DEFAULT_TIME;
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
  title: string = ROUTINE_SERVICE_TITLE,
  /** `HH:mm`. Left out, an existing time stays and a new service is 9:00 AM. */
  nextServiceTime?: string
): Promise<void> {
  const pending = await dbFirst<{ id: string; due_time: string | null }>(
    db,
    'SELECT id, due_time FROM maintenance_records WHERE asset_id = ? AND title = ? AND completed_date IS NULL ORDER BY due_date LIMIT 1',
    [assetId, title]
  );

  if (!nextServiceDate) {
    await dbRun(db, 'DELETE FROM maintenance_records WHERE asset_id = ? AND title = ? AND completed_date IS NULL', [assetId, title]);
  } else if (pending) {
    const time = nextServiceTime === undefined ? storedServiceTime(pending.due_time) : storedServiceTime(nextServiceTime);
    await dbRun(db, 'UPDATE maintenance_records SET due_date = ?, due_time = ? WHERE id = ?', [nextServiceDate, time, pending.id]);
  } else {
    await dbRun(
      db,
      `INSERT INTO maintenance_records (id, asset_id, title, due_date, due_time, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
      [createId('svc'), assetId, title, nextServiceDate, storedServiceTime(nextServiceTime), Date.now()]
    );
  }
  await syncNextServiceDate(db, assetId);
}

/** One schedule change at a time, so two quick picks cannot overwrite each other. */
let nextServiceQueue: Promise<void> = Promise.resolve();

/**
 * Saves the next service date and time from a screen that is not already inside a transaction.
 * Clearing the date removes the pending service. The time defaults to 9:00 AM.
 */
export function saveNextServiceSchedule(
  db: SQLiteDatabase,
  assetId: string,
  nextServiceDate: string | undefined,
  nextServiceTime?: string
): Promise<void> {
  const run = nextServiceQueue.then(async () => {
    await assertVaultEditable(db, 'asset', assetId);
    await dbTransaction(db, async () => {
      await applyScheduledService(db, assetId, nextServiceDate, ROUTINE_SERVICE_TITLE, nextServiceTime);
    });
  });
  nextServiceQueue = run.catch(() => undefined);
  return run;
}

/**
 * Keeps calibration and safety-inspection reminders in step with the dates on a Work item.
 * A date that was never set is left alone, so a reminder logged from the service sheet is not wiped by an ordinary save.
 * Filing the item as anything other than Work clears those two reminders. Completed history stays.
 */
export async function syncWorkSchedules(
  db: SQLiteDatabase,
  assetId: string,
  recordClass: string | undefined,
  specs: Record<string, string>
): Promise<void> {
  // A home item can carry a calibration or a safety inspection scheduled from the Maintenance tab.
  // Those stay. Work filing still follows the dates written on the item.
  if (recordClass !== 'work') return;
  const calibration = workDue(specs, WORK_SPEC.calibrationDue);
  const inspection = workDue(specs, WORK_SPEC.inspectionDue);
  if (calibration !== null) await applyScheduledService(db, assetId, calibration, CALIBRATION_TITLE);
  if (inspection !== null) await applyScheduledService(db, assetId, inspection, INSPECTION_TITLE);
}

export { SERVICE_KINDS, type ServiceKind };

export interface LogServiceInput {
  /** What was done. Becomes the record's title, for example "Calibration". */
  title: string;
  /** ISO date it was done. Defaults to today. */
  date?: string;
  cost?: number;
  notes?: string;
  /** Days until it is next due. Left out, the item's own service interval (if any) is used. `null` books nothing next. */
  nextDueInDays?: number | null;
}

/**
 * Records work that has already been done, in one step, without needing a scheduled task first. It adds a completed
 * record dated `date`, then books the next one: `nextDueInDays` if given, else the item's service interval, else
 * nothing. A pending record with the same title is moved rather than duplicated, so logging a calibration twice never
 * leaves two "Calibration" reminders. When no next one is booked, that pending reminder is cleared, because the work it
 * was waiting for has been done. A routine service reminder counts as the same thing as "Service". All in one transaction.
 */
export async function logServiceEntry(db: SQLiteDatabase, assetId: string, input: LogServiceInput): Promise<void> {
  await assertVaultEditable(db, 'asset', assetId);
  const title = input.title.trim();
  if (title === '') throw new Error('Say what was done.');
  const date = input.date ?? todayIso();

  await dbTransaction(db, async () => {
    const asset = await dbFirst<{ id: string; interval_days: number | null; specs_json: string | null }>(
      db,
      'SELECT id, maintenance_interval_days AS interval_days, specs_json FROM assets WHERE id = ? AND deleted_at IS NULL',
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
    const hasExplicit = typeof explicit === 'number' && Number.isFinite(explicit) && explicit >= 0 && explicit <= 3650;
    const specs = parseSpecs(asset.specs_json ?? '');
    const named =
      title === CALIBRATION_TITLE
        ? workEvery(specs, WORK_SPEC.calibrationEvery)
        : title === INSPECTION_TITLE
          ? workEvery(specs, WORK_SPEC.inspectionEvery)
          : null;
    // `null` is a choice to book nothing, even when the item has an interval.
    // A calibration or inspection uses its own interval when one was set, and otherwise the item's service interval.
    const span = explicit === null ? null : hasExplicit ? Math.round(explicit) : (named ?? asset.interval_days);
    // The reminders this work answers: the same title, and the routine service reminder when this is a service.
    const answered = title === 'Service' ? [title, ROUTINE_SERVICE_TITLE] : [title];
    const placeholders = answered.map(() => '?').join(', ');
    // Zero is a real booking: next due today. An empty interval still books nothing.
    if (span !== null && (hasExplicit || span > 0)) {
      const next = addDaysIso(date, span);
      const same = await dbFirst<{ id: string }>(
        db,
        `SELECT id FROM maintenance_records WHERE asset_id = ? AND title IN (${placeholders}) AND completed_date IS NULL
         ORDER BY due_date LIMIT 1`,
        [assetId, ...answered]
      );
      if (same) {
        await dbRun(db, 'UPDATE maintenance_records SET due_date = ? WHERE id = ?', [next, same.id]);
        // A service and a routine-service reminder are one thing; keep the moved one only.
        await dbRun(
          db,
          `DELETE FROM maintenance_records WHERE asset_id = ? AND title IN (${placeholders}) AND completed_date IS NULL AND id <> ?`,
          [assetId, ...answered, same.id]
        );
      } else {
        await dbRun(
          db,
          'INSERT INTO maintenance_records (id, asset_id, title, due_date, created_at) VALUES (?, ?, ?, ?, ?)',
          [createId('svc'), assetId, title, next, Date.now()]
        );
      }
    } else {
      // Nothing next is booked, so a reminder for this work would only sit there overdue.
      await dbRun(
        db,
        `DELETE FROM maintenance_records WHERE asset_id = ? AND title IN (${placeholders}) AND completed_date IS NULL`,
        [assetId, ...answered]
      );
    }
    await syncNextServiceDate(db, assetId);
  });
}

export interface CompleteMaintenanceInput {
  cost?: number;
  notes?: string;
  /** Who did the work. Blank is stored as none. */
  provider?: string;
  /** ISO date it was done. Defaults to today. A future day is refused. */
  completedDate?: string;
  /** A temporary photo or scan. Copied into receipts and kept on this visit. */
  receiptUri?: string;
}

/** A whole number of days this task repeats, or null when it does not. `undefined` means "leave it". */
function cleanInterval(value: number | null | undefined): number | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (!Number.isInteger(value) || value < 1 || value > 3650) throw new Error('Enter a number of days between 1 and 3650.');
  return value;
}

/** The gap used to book the next visit: this task's own, then a named interval, then the item's service interval. */
function spanForTask(title: string, own: number | null, specsJson: string | null, assetInterval: number | null): number | null {
  if (own != null && own > 0) return own;
  const specs = parseSpecs(specsJson ?? '');
  const named =
    title === CALIBRATION_TITLE
      ? workEvery(specs, WORK_SPEC.calibrationEvery)
      : title === INSPECTION_TITLE
        ? workEvery(specs, WORK_SPEC.inspectionEvery)
        : null;
  if (title === CALIBRATION_TITLE || title === INSPECTION_TITLE) return named ?? (assetInterval != null && assetInterval > 0 ? assetInterval : null);
  return assetInterval != null && assetInterval > 0 ? assetInterval : null;
}

/**
 * Marks a record done and books the next one from this task's own interval. The date defaults to today and can be
 * an earlier day. All in one transaction, so every screen watching these tables sees a consistent result.
 */
export async function completeMaintenance(db: SQLiteDatabase, recordId: string, input: CompleteMaintenanceInput): Promise<void> {
  await assertVaultEditable(db, 'service', recordId);
  const completedDate = input.completedDate ?? todayIso();
  if (!isValidIsoDate(completedDate) || completedDate > todayIso()) throw new Error('Pick today or an earlier day.');
  const receiptUri = input.receiptUri ? await (await import('@/lib/mediaStorage')).persistMedia(input.receiptUri, 'receipts') : null;
  try {
    await dbTransaction(db, async () => {
      const record = await dbFirst<MaintenanceRow & { asset_interval_days: number | null; specs_json: string | null }>(
        db,
        `SELECT m.*, a.maintenance_interval_days AS asset_interval_days, a.specs_json
         FROM maintenance_records m JOIN assets a ON a.id = m.asset_id WHERE m.id = ?`,
        [recordId]
      );
      if (!record) throw new Error('Maintenance record not found.');
      if (record.completed_date !== null) throw new Error('This service is already completed.');

      await dbRun(
        db,
        `UPDATE maintenance_records
         SET completed_date = ?, cost_cents = ?, notes = ?, provider = ?, receipt_uri = ?
         WHERE id = ?`,
        [
          completedDate,
          input.cost === undefined ? null : toCents(input.cost),
          input.notes?.trim() || null,
          input.provider?.trim() || null,
          receiptUri,
          recordId,
        ]
      );

      const span = spanForTask(record.title, record.interval_days ?? null, record.specs_json, record.asset_interval_days);
      if (span !== null) {
        await dbRun(
          db,
          `INSERT INTO maintenance_records (id, asset_id, title, due_date, due_time, interval_days, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [createId('svc'), record.asset_id, record.title, addDaysIso(completedDate, span), record.due_time ?? null, span, Date.now()]
        );
      }
      await syncNextServiceDate(db, record.asset_id);
    });
  } catch (error) {
    if (receiptUri) (await import('@/lib/mediaStorage')).deleteMedia(receiptUri);
    throw error;
  }
}

export interface ScheduleMaintenanceInput {
  title: string;
  dueDate: string;
  /** `HH:mm`. Left out, the time is 9:00 AM. */
  dueTime?: string;
  /** Days until it repeats. Null clears a repeat. */
  intervalDays?: number | null;
}

/** Writes a calibration or inspection date onto the item, so a later save of a work item does not disagree with the queue. */
async function rememberNamedSchedule(
  db: SQLiteDatabase,
  assetId: string,
  title: string,
  dueDate: string,
  intervalDays: number | null | undefined
): Promise<void> {
  if (title !== CALIBRATION_TITLE && title !== INSPECTION_TITLE && title !== ROUTINE_SERVICE_TITLE) return;
  if (title === ROUTINE_SERVICE_TITLE) {
    if (intervalDays === undefined) return;
    await dbRun(db, 'UPDATE assets SET maintenance_interval_days = ? WHERE id = ?', [intervalDays, assetId]);
    return;
  }
  const asset = await dbFirst<{ specs_json: string | null }>(db, 'SELECT specs_json FROM assets WHERE id = ?', [assetId]);
  if (!asset) return;
  const specs = parseSpecs(asset.specs_json ?? '');
  const dueKey = title === CALIBRATION_TITLE ? WORK_SPEC.calibrationDue : WORK_SPEC.inspectionDue;
  const everyKey = title === CALIBRATION_TITLE ? WORK_SPEC.calibrationEvery : WORK_SPEC.inspectionEvery;
  specs[dueKey] = dueDate;
  if (intervalDays === null) delete specs[everyKey];
  else if (intervalDays) specs[everyKey] = String(intervalDays);
  await dbRun(db, 'UPDATE assets SET specs_json = ? WHERE id = ?', [serializeSpecs(specs), assetId]);
}

/**
 * Puts a routine service, calibration or safety inspection on an item that already exists.
 * A pending task with the same title is moved to the new date rather than duplicated.
 */
export async function scheduleMaintenance(db: SQLiteDatabase, assetId: string, input: ScheduleMaintenanceInput): Promise<void> {
  await assertVaultEditable(db, 'asset', assetId);
  const title = input.title.trim();
  if (title === '') throw new Error('Say what to schedule.');
  if (!isValidIsoDate(input.dueDate)) throw new Error('Pick the day it is due.');
  const intervalDays = cleanInterval(input.intervalDays);
  await dbTransaction(db, async () => {
    const asset = await dbFirst<{ id: string }>(db, 'SELECT id FROM assets WHERE id = ? AND deleted_at IS NULL', [assetId]);
    if (!asset) throw new Error('Item not found.');
    await applyScheduledService(db, assetId, input.dueDate, title, input.dueTime);
    if (intervalDays !== undefined) {
      await dbRun(
        db,
        'UPDATE maintenance_records SET interval_days = ? WHERE asset_id = ? AND title = ? AND completed_date IS NULL',
        [intervalDays, assetId, title]
      );
    }
    await rememberNamedSchedule(db, assetId, title, input.dueDate, intervalDays);
  });
}

/**
 * Moves a pending task to another day and time, and can change how often it repeats.
 * Reminder lead times are stored separately and are not touched here.
 */
export async function rescheduleMaintenance(db: SQLiteDatabase, recordId: string, input: ScheduleMaintenanceInput): Promise<void> {
  await assertVaultEditable(db, 'service', recordId);
  if (!isValidIsoDate(input.dueDate)) throw new Error('Pick the day it is due.');
  const intervalDays = cleanInterval(input.intervalDays);
  await dbTransaction(db, async () => {
    const record = await dbFirst<{ id: string; asset_id: string; title: string; completed_date: string | null }>(
      db,
      'SELECT id, asset_id, title, completed_date FROM maintenance_records WHERE id = ?',
      [recordId]
    );
    if (!record) throw new Error('Maintenance record not found.');
    if (record.completed_date !== null) throw new Error('This service is already completed.');
    const time = input.dueTime === undefined ? undefined : storedServiceTime(input.dueTime);
    if (time === undefined) {
      await dbRun(db, 'UPDATE maintenance_records SET due_date = ? WHERE id = ?', [input.dueDate, recordId]);
    } else {
      await dbRun(db, 'UPDATE maintenance_records SET due_date = ?, due_time = ? WHERE id = ?', [input.dueDate, time, recordId]);
    }
    if (intervalDays !== undefined) {
      await dbRun(db, 'UPDATE maintenance_records SET interval_days = ? WHERE id = ?', [intervalDays, recordId]);
    }
    await rememberNamedSchedule(db, record.asset_id, record.title, input.dueDate, intervalDays);
    await syncNextServiceDate(db, record.asset_id);
  });
}
