import type { SQLiteDatabase } from 'expo-sqlite';

import { DEFAULT_ACCOUNT_TYPE, parseAccountType, type AccountType } from '@/features/account/accountType';

import { dbFirst, dbRun } from '../query';

/** User preferences live in the `app_meta` key/value table, under a `pref.` prefix. */
const PREFIX = 'pref.';

export const PREFERENCE_KEYS = {
  vaultBiometricLock: 'vault_biometric_lock',
  remindersEnabled: 'reminders_enabled',
  welcomeSeen: 'welcome_slides_v2',
  accountType: 'account_type',
  autoSync: 'auto_sync',
} as const;

export type PreferenceKey = (typeof PREFERENCE_KEYS)[keyof typeof PREFERENCE_KEYS];

export async function getBooleanPreference(
  db: SQLiteDatabase,
  key: PreferenceKey,
  fallback: boolean
): Promise<boolean> {
  const row = await dbFirst<{ value: string }>(db, 'SELECT value FROM app_meta WHERE key = ?', [PREFIX + key]);
  return row ? row.value === '1' : fallback;
}

export async function setBooleanPreference(db: SQLiteDatabase, key: PreferenceKey, value: boolean): Promise<void> {
  await dbRun(db, 'INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)', [PREFIX + key, value ? '1' : '0']);
}

/** Whether the Vault asks for Face ID or a fingerprint. On unless the user turned it off. */
export function getVaultLockRequired(db: SQLiteDatabase): Promise<boolean> {
  return getBooleanPreference(db, PREFERENCE_KEYS.vaultBiometricLock, true);
}

/** Whether warranty and service reminders are scheduled. Off until the owner opts in and grants permission. */
export function getRemindersEnabled(db: SQLiteDatabase): Promise<boolean> {
  return getBooleanPreference(db, PREFERENCE_KEYS.remindersEnabled, false);
}

export function setRemindersEnabled(db: SQLiteDatabase, enabled: boolean): Promise<void> {
  return setBooleanPreference(db, PREFERENCE_KEYS.remindersEnabled, enabled);
}

/** Whether the app syncs in the background while signed in. On unless the owner turned it off. */
export function getAutoSync(db: SQLiteDatabase): Promise<boolean> {
  return getBooleanPreference(db, PREFERENCE_KEYS.autoSync, true);
}

export function setAutoSync(db: SQLiteDatabase, enabled: boolean): Promise<void> {
  return setBooleanPreference(db, PREFERENCE_KEYS.autoSync, enabled);
}

/** Whether the first-run welcome has been shown (and finished or skipped). */
export function getWelcomeSeen(db: SQLiteDatabase): Promise<boolean> {
  return getBooleanPreference(db, PREFERENCE_KEYS.welcomeSeen, false);
}

export function setWelcomeSeen(db: SQLiteDatabase, seen = true): Promise<void> {
  return setBooleanPreference(db, PREFERENCE_KEYS.welcomeSeen, seen);
}

/** What the owner uses Regista for: personal, business or both. Personal until they say otherwise. */
export async function getAccountType(db: SQLiteDatabase): Promise<AccountType> {
  const row = await dbFirst<{ value: string }>(db, 'SELECT value FROM app_meta WHERE key = ?', [
    PREFIX + PREFERENCE_KEYS.accountType,
  ]);
  return row ? parseAccountType(row.value) : DEFAULT_ACCOUNT_TYPE;
}

export async function setAccountType(db: SQLiteDatabase, accountType: AccountType): Promise<void> {
  await dbRun(db, 'INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)', [
    PREFIX + PREFERENCE_KEYS.accountType,
    accountType,
  ]);
}

export function setVaultLockRequired(db: SQLiteDatabase, required: boolean): Promise<void> {
  return setBooleanPreference(db, PREFERENCE_KEYS.vaultBiometricLock, required);
}
