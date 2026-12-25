import type { SQLiteDatabase } from 'expo-sqlite';

import {
  parseOverrides,
  parseSchedule,
  sanitizeOffsets,
  sanitizeOverride,
  sanitizeSchedule,
  type ItemReminderOverride,
  type ReminderSchedule,
} from '@/domain/reminders/reminderSchedule';
import { isStandardWarrantyLeads, parseWarrantyReminderLeads } from '@/domain/reminders/warrantyReminders';

import { getTextPreference, PREFERENCE_KEYS, setTextPreference } from './preferences';
import { assertVaultEditable } from './vaultAccess';

/**
 * The reminder cadence and times, saved on the phone in `app_meta`: one global schedule, and a small override
 * per service. Both are JSON that is checked on the way in and the way out, so a hand-edited or damaged value
 * can never schedule something odd.
 */

export async function getReminderSchedule(db: SQLiteDatabase): Promise<ReminderSchedule> {
  return parseSchedule(await getTextPreference(db, PREFERENCE_KEYS.reminderSchedule));
}

export async function setReminderSchedule(db: SQLiteDatabase, schedule: ReminderSchedule): Promise<void> {
  await setTextPreference(db, PREFERENCE_KEYS.reminderSchedule, JSON.stringify(sanitizeSchedule(schedule)));
}

export async function getReminderOverrides(db: SQLiteDatabase): Promise<Record<string, ItemReminderOverride>> {
  return parseOverrides(await getTextPreference(db, PREFERENCE_KEYS.reminderOverrides));
}

async function writeOverrides(db: SQLiteDatabase, overrides: Record<string, ItemReminderOverride>): Promise<void> {
  await setTextPreference(db, PREFERENCE_KEYS.reminderOverrides, JSON.stringify(overrides));
}

/**
 * Read-then-write of the one overrides value, one at a time. This deliberately does not open a database
 * transaction: SQLite cannot nest them on the app's shared connection, so a transaction here would collide with
 * sync or any other writer that happened to be mid-transaction ("cannot start a transaction within a
 * transaction"). The value is a single row, so queueing the changes in order is enough to keep them from
 * overwriting each other.
 */
let overridesQueue: Promise<void> = Promise.resolve();

function changeOverrides(
  db: SQLiteDatabase,
  change: (overrides: Record<string, ItemReminderOverride>) => boolean
): Promise<void> {
  const run = overridesQueue.then(async () => {
    const overrides = await getReminderOverrides(db);
    if (change(overrides)) await writeOverrides(db, overrides);
  });
  // A failed change must not block the ones behind it.
  overridesQueue = run.catch(() => undefined);
  return run;
}

/** Changes one service's override from what is stored now. Returning `undefined` clears it. */
export function updateReminderOverride(
  db: SQLiteDatabase,
  itemId: string,
  change: (current: ItemReminderOverride | undefined) => ItemReminderOverride | undefined
): Promise<void> {
  return changeOverrides(db, (overrides) => {
    const next = change(overrides[itemId]);
    const clean = next ? sanitizeOverride(next) : null;
    if (clean) overrides[itemId] = clean;
    else delete overrides[itemId];
    return true;
  });
}

/** Drops overrides for services that are gone or finished, and snoozes that have already fired. */
export function pruneReminderOverrides(
  db: SQLiteDatabase,
  pendingIds: ReadonlySet<string>,
  now: number
): Promise<void> {
  return changeOverrides(db, (overrides) => {
    let changed = false;
    for (const [id, override] of Object.entries(overrides)) {
      if (!pendingIds.has(id)) {
        delete overrides[id];
        changed = true;
      } else if (override.snoozeUntil !== undefined && override.snoozeUntil <= now) {
        const rest = { ...override };
        delete rest.snoozeUntil;
        const clean = sanitizeOverride(rest);
        if (clean) overrides[id] = clean;
        else delete overrides[id];
        changed = true;
      }
    }
    return changed;
  });
}

export async function getWarrantyReminderLeads(db: SQLiteDatabase): Promise<Record<string, number[]>> {
  return parseWarrantyReminderLeads(await getTextPreference(db, PREFERENCE_KEYS.warrantyReminderLeads));
}

let warrantyQueue: Promise<void> = Promise.resolve();

/**
 * Saves the warranty days for one item. The standard 14 and 3 days are stored as nothing, so a reset and an
 * untouched item read the same.
 */
export function setWarrantyReminderLeads(
  db: SQLiteDatabase,
  assetId: string,
  leads: readonly number[] | undefined
): Promise<void> {
  const run = warrantyQueue.then(async () => {
    await assertVaultEditable(db, 'asset', assetId);
    const saved = await getWarrantyReminderLeads(db);
    const clean = leads === undefined ? null : sanitizeOffsets([...leads]);
    if (!clean || isStandardWarrantyLeads(clean)) delete saved[assetId];
    else saved[assetId] = clean;
    await setTextPreference(db, PREFERENCE_KEYS.warrantyReminderLeads, JSON.stringify(saved));
  });
  warrantyQueue = run.catch(() => undefined);
  return run;
}
