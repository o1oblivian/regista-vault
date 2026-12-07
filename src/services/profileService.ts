import type { SQLiteDatabase } from 'expo-sqlite';

import { LOCAL_PROFILE_ID, saveLocalProfile } from '@/db/repositories/profiles';
import { getBusinessTrade, getCrewSize, setBusinessTrade, setCrewSize } from '@/db/repositories/preferences';
import { preferenceTradeFor } from '@/features/account/businessProfile';
import type { RemoteOnboarding } from '@/features/onboarding/onboardingGate';
import {
  EMPTY_PROFILE_FIELDS,
  crewSizeForTier,
  parseProfileFields,
  type ProfileFields,
} from '@/features/onboarding/profileFields';
import { getSupabase } from '@/services/supabase/client';

export interface RemoteProfile {
  state: Exclude<RemoteOnboarding, 'pending'>;
  /** What the account chose in setup. Empty unless the server has a completed profile. */
  fields: ProfileFields;
}

const UNKNOWN: RemoteProfile = { state: 'unknown', fields: EMPTY_PROFILE_FIELDS };

const DETAIL_COLUMNS = 'onboarding_completed, account_type, commercial_trade, crew_tier, plan_tier';

/**
 * What the server's profiles table says about this account.
 * If the answer columns are not on the server yet (migration 0008 not run), it still reads the flag, so an account
 * that finished setup is never sent through it again because of a missing column.
 */
export async function fetchRemoteProfile(userId: string): Promise<RemoteProfile> {
  const client = getSupabase();
  if (!client || userId === '') return UNKNOWN;
  try {
    let result = await client.from('profiles').select(DETAIL_COLUMNS).eq('id', userId).maybeSingle();
    if (result.error) {
      result = await client.from('profiles').select('onboarding_completed').eq('id', userId).maybeSingle();
    }
    if (result.error) return UNKNOWN;
    if (!result.data) return { state: 'incomplete', fields: EMPTY_PROFILE_FIELDS };
    const row = result.data as Record<string, unknown>;
    return row.onboarding_completed === true
      ? { state: 'completed', fields: parseProfileFields(row) }
      : { state: 'incomplete', fields: EMPTY_PROFILE_FIELDS };
  } catch {
    return UNKNOWN;
  }
}

/**
 * Marks the account complete on the server along with its answers. Returns false when it could not, so the caller can
 * try again later. If the answer columns are missing on the server, the flag alone is saved so access still follows
 * the account to another phone.
 */
export async function markRemoteProfile(userId: string, fields: ProfileFields): Promise<boolean> {
  const client = getSupabase();
  if (!client || userId === '') return false;
  try {
    const full = await client.from('profiles').upsert(
      {
        id: userId,
        onboarding_completed: true,
        account_type: fields.accountType,
        commercial_trade: fields.commercialTrade,
        crew_tier: fields.crewTier,
        plan_tier: fields.planTier,
      },
      { onConflict: 'id' }
    );
    if (!full.error) return true;
    const flagOnly = await client.from('profiles').upsert({ id: userId, onboarding_completed: true }, { onConflict: 'id' });
    return !flagOnly.error;
  } catch {
    return false;
  }
}

/**
 * Finishes setup: saves the answers and the completed flag on the phone first, so the person is never stuck on a bad
 * connection, then on the server. A failed server write is retried the next time the app opens with this account.
 */
export async function completeOnboarding(
  db: SQLiteDatabase,
  userId: string,
  fields: ProfileFields
): Promise<{ savedRemotely: boolean }> {
  await saveLocalProfile(db, userId, fields, true);
  if (userId === LOCAL_PROFILE_ID) return { savedRemotely: false };
  return { savedRemotely: await markRemoteProfile(userId, fields) };
}

/**
 * Brings a completed profile from the server onto this phone: the row itself, and the trade and crew the rest of the
 * app reads. Anything already chosen on this phone is kept.
 */
export async function applyRemoteProfile(db: SQLiteDatabase, userId: string, fields: ProfileFields): Promise<void> {
  await saveLocalProfile(db, userId, fields, true);
  if (fields.commercialTrade && (await getBusinessTrade(db)) === null) {
    await setBusinessTrade(db, preferenceTradeFor(fields.commercialTrade));
  }
  const crew = crewSizeForTier(fields.crewTier);
  if (crew && (await getCrewSize(db)) === null) await setCrewSize(db, crew);
}
