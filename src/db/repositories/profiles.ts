import type { SQLiteDatabase } from 'expo-sqlite';

import { EMPTY_PROFILE_FIELDS, parseProfileFields, type ProfileFields } from '@/features/onboarding/profileFields';

import { dbFirst, dbRun } from '../query';

/**
 * The local copy of each account's profile. `onboarding_completed` is false until the account has finished setup
 * (account type, trade and crew, plan). The phone can hold several accounts, so every row is keyed by user id.
 *
 * Someone who continues without an account has no user id. Their finished setup is stored under `LOCAL_PROFILE_ID`,
 * so the next launch opens the vault instead of the sign-in screen.
 */
export const LOCAL_PROFILE_ID = 'local';

export interface LocalProfile {
  completed: boolean;
  fields: ProfileFields;
}

interface ProfileRow {
  onboarding_completed: number;
  account_type: string | null;
  commercial_trade: string | null;
  crew_tier: string | null;
  plan_tier: string | null;
}

/** This account's profile, or null when the phone has no row for it yet. */
export async function getLocalProfile(db: SQLiteDatabase, userId: string): Promise<LocalProfile | null> {
  if (userId === '') return null;
  const row = await dbFirst<ProfileRow>(
    db,
    `SELECT onboarding_completed, account_type, commercial_trade, crew_tier, plan_tier
     FROM profiles WHERE user_id = ?`,
    [userId]
  );
  return row ? { completed: row.onboarding_completed === 1, fields: parseProfileFields(row) } : null;
}

/** True or false for this account, or null when the phone has no row for it yet. */
export async function getLocalOnboarding(db: SQLiteDatabase, userId: string): Promise<boolean | null> {
  return (await getLocalProfile(db, userId))?.completed ?? null;
}

/** Creates the row as not completed when there is none. A row that already exists is left alone. */
export async function ensureLocalProfile(db: SQLiteDatabase, userId: string): Promise<void> {
  if (userId === '') return;
  await dbRun(
    db,
    'INSERT OR IGNORE INTO profiles (user_id, onboarding_completed, updated_at) VALUES (?, 0, ?)',
    [userId, Date.now()]
  );
}

/** Saves the answers and whether setup is finished, as one row, so the two can never disagree. */
export async function saveLocalProfile(
  db: SQLiteDatabase,
  userId: string,
  fields: ProfileFields,
  completed: boolean
): Promise<void> {
  if (userId === '') return;
  await dbRun(
    db,
    `INSERT INTO profiles (user_id, onboarding_completed, account_type, commercial_trade, crew_tier, plan_tier, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (user_id) DO UPDATE SET
       onboarding_completed = excluded.onboarding_completed,
       account_type         = excluded.account_type,
       commercial_trade     = excluded.commercial_trade,
       crew_tier            = excluded.crew_tier,
       plan_tier            = excluded.plan_tier,
       updated_at           = excluded.updated_at`,
    [
      userId,
      completed ? 1 : 0,
      fields.accountType,
      fields.commercialTrade,
      fields.crewTier,
      fields.planTier,
      Date.now(),
    ]
  );
}

/** Flips the flag only, keeping any answers already saved. */
export async function setLocalOnboarding(db: SQLiteDatabase, userId: string, completed: boolean): Promise<void> {
  if (userId === '') return;
  const existing = await getLocalProfile(db, userId);
  await saveLocalProfile(db, userId, existing?.fields ?? EMPTY_PROFILE_FIELDS, completed);
}
