import type { SQLiteDatabase } from 'expo-sqlite';

import { setBusinessTrade, setCrewSize } from '@/db/repositories/preferences';
import { LOCAL_PROFILE_ID } from '@/db/repositories/profiles';
import { getActiveSubscription } from '@/db/repositories/subscriptions';
import { preferenceTradeFor } from '@/domain/account/businessProfile';
import { buildProfileFields } from '@/domain/account/profileFields';
import { groupOfTier } from '@/domain/subscription/tiers';
import { completeOnboarding } from '@/services/auth/profileService';
import type { SubscriptionTierId } from '@/types/subscription';

import type { OnboardingAnswers } from './onboardingParams';

/**
 * Saves the setup answers and marks it finished, then the caller opens the vault.
 * A signed-in account is saved on the phone and on Supabase. Someone without an account is saved on the phone only,
 * under the local profile, which is what lets the next launch skip the auth screen.
 */
export async function finishSetup(
  db: SQLiteDatabase,
  userId: string | null,
  answers: OnboardingAnswers,
  tierId: SubscriptionTierId | null
): Promise<void> {
  if (!answers.account) return;
  const ownerId = userId && userId !== '' ? userId : LOCAL_PROFILE_ID;
  if (answers.account === 'business' && answers.trade && answers.crew) {
    await setBusinessTrade(db, preferenceTradeFor(answers.trade));
    await setCrewSize(db, answers.crew);
  }
  await completeOnboarding(
    db,
    ownerId,
    buildProfileFields({ account: answers.account, trade: answers.trade, crew: answers.crew, tierId })
  );
}

/**
 * `finishSetup` with the plan the account already holds in the chosen group, if any. A new account has none. An
 * account that comes back from a purchase made earlier, or on another phone, keeps the plan it paid for. A plan in the
 * other group does not count: an old Residential plan is not what a Commercial account just picked.
 */
export async function finishSetupWithCurrentPlan(
  db: SQLiteDatabase,
  userId: string | null,
  answers: OnboardingAnswers
): Promise<void> {
  const group = answers.account === 'business' ? 'industrial' : 'residential';
  const active = await getActiveSubscription(db, userId ?? '');
  await finishSetup(db, userId, answers, active && groupOfTier(active.tierId) === group ? active.tierId : null);
}
