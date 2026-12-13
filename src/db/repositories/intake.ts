import type { SQLiteDatabase } from 'expo-sqlite';

import { addDaysIso, isValidIsoDate, todayIso } from '@/lib/dates';
import { toCents } from '@/lib/money';

import { dbRun, dbTransaction } from '../query';
import { applyScheduledService, ROUTINE_SERVICE_TITLE } from './maintenance';

export const MAX_SERVICE_INTERVAL_DAYS = 3650;

export interface PurchaseDetails {
  /** Whole dollars and cents, AUD. */
  price: number;
  /** ISO `YYYY-MM-DD`. */
  date: string;
  store?: string;
}

/** Confirms what was paid, when and where, after the owner checks it against the receipt just scanned. */
export async function updatePurchaseDetails(db: SQLiteDatabase, assetId: string, details: PurchaseDetails): Promise<void> {
  if (!(details.price > 0)) throw new Error('Enter the amount paid.');
  if (!isValidIsoDate(details.date)) throw new Error('Enter the purchase date as YYYY-MM-DD.');
  const store = details.store?.trim();
  await dbRun(
    db,
    'UPDATE assets SET purchase_price_cents = ?, purchase_date = ?, store = ?, updated_at = ? WHERE id = ?',
    [toCents(details.price), details.date, store ? store : null, Date.now(), assetId]
  );
}

/**
 * Why a first service date cannot be used, or undefined when it can. Today counts: its reminder fires that day.
 * A date in the past never fires, so it is refused rather than saved as an overdue service nobody asked for.
 */
export function serviceDateProblem(isoDate: string, today: string = todayIso()): string | undefined {
  if (!isValidIsoDate(isoDate)) return 'Pick the service date from the calendar.';
  if (isoDate < today) return 'That date has already passed, so no reminder could fire. Pick today or a later day.';
  return undefined;
}

/**
 * Turns on recurring servicing: stores the interval on the item and makes sure it has a pending first service.
 * The first service is `firstDue` when the owner picked a date, otherwise `days` from today. The reminder schedule
 * follows from that record, so the notification dates appear with it. Service history lives in `maintenance_records`.
 */
export async function scheduleRecurringService(db: SQLiteDatabase, assetId: string, days: number, firstDue?: string): Promise<string> {
  if (!Number.isInteger(days) || days < 1 || days > MAX_SERVICE_INTERVAL_DAYS) {
    throw new Error(`Enter a whole number of days from 1 to ${MAX_SERVICE_INTERVAL_DAYS}.`);
  }
  if (firstDue !== undefined) {
    const problem = serviceDateProblem(firstDue);
    if (problem) throw new Error(problem);
  }
  const due = firstDue ?? addDaysIso(todayIso(), days);
  await dbTransaction(db, async () => {
    await dbRun(db, 'UPDATE assets SET maintenance_interval_days = ?, updated_at = ? WHERE id = ?', [days, Date.now(), assetId]);
    await applyScheduledService(db, assetId, due, ROUTINE_SERVICE_TITLE);
  });
  return due;
}

/** Turns recurring servicing off: clears the interval and any pending service. Past services are kept. */
export async function clearRecurringService(db: SQLiteDatabase, assetId: string): Promise<void> {
  await dbTransaction(db, async () => {
    await dbRun(db, 'UPDATE assets SET maintenance_interval_days = NULL, updated_at = ? WHERE id = ?', [Date.now(), assetId]);
    await applyScheduledService(db, assetId, undefined);
  });
}
