import type { SQLiteDatabase } from 'expo-sqlite';

import { setBusinessTrade, setCrewSize } from '@/db/repositories/preferences';
import { LOCAL_PROFILE_ID } from '@/db/repositories/profiles';
import { preferenceTradeFor } from '@/domain/account/businessProfile';
import { buildProfileFields } from '@/domain/account/profileFields';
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
