import type { SQLiteDatabase } from 'expo-sqlite';

import { warrantyEndAfterPurchaseChange } from '@/domain/assets/warranty';
import { addDaysIso, isValidIsoDate, todayIso } from '@/lib/dates';
import { toCents } from '@/lib/money';

import { dbFirst, dbRun, dbTransaction } from '../query';
import { applyScheduledService, ROUTINE_SERVICE_TITLE } from './maintenance';
import { assertVaultEditable } from './vaultAccess';

export const MAX_SERVICE_INTERVAL_DAYS = 3650;

export interface PurchaseDetails {
  /** Whole dollars and cents, AUD. */
  price: number;
  /** ISO `YYYY-MM-DD`. */
  date: string;
  store?: string;
}

/**
 * Confirms what was paid, when and where, after the owner checks it against the receipt just scanned, or types it in
 * for an item Quick Save filed with no price. A warranty that runs one standard term from the old purchase date
 * moves with the new one, so an item bought last year does not keep a first year that starts today.
 */
export async function updatePurchaseDetails(db: SQLiteDatabase, assetId: string, details: PurchaseDetails): Promise<void> {
  await assertVaultEditable(db, 'asset', assetId);
  if (!(details.price > 0)) throw new Error('Enter the amount paid.');
  if (!isValidIsoDate(details.date)) throw new Error('Enter the purchase date as YYYY-MM-DD.');
  const store = details.store?.trim();
  const before = await dbFirst<{ purchase_date: string; warranty_end_date: string }>(
    db,
    'SELECT purchase_date, warranty_end_date FROM assets WHERE id = ?',
    [assetId]
  );
  const warrantyEnd = before
    ? warrantyEndAfterPurchaseChange(before.purchase_date, details.date, before.warranty_end_date)
    : undefined;
  await dbRun(
    db,
    `UPDATE assets SET purchase_price_cents = ?, purchase_date = ?, warranty_end_date = COALESCE(?, warranty_end_date),
       store = ?, updated_at = ? WHERE id = ?`,
    [toCents(details.price), details.date, warrantyEnd ?? null, store ? store : null, Date.now(), assetId]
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
  await assertVaultEditable(db, 'asset', assetId);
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
  await assertVaultEditable(db, 'asset', assetId);
  await dbTransaction(db, async () => {
    await dbRun(db, 'UPDATE assets SET maintenance_interval_days = NULL, updated_at = ? WHERE id = ?', [Date.now(), assetId]);
    await applyScheduledService(db, assetId, undefined);
  });
}
