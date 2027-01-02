import type { SQLiteDatabase } from 'expo-sqlite';

import { LOCAL_PROFILE_ID, setLocalOnboarding } from '@/db/repositories/profiles';
import { setLocalOnly } from '@/features/auth/localOnly';
import { signOut } from '@/services/auth/authService';

/**
 * Development/testing helper behind "Reset Welcome / Onboarding": clears the in-session guest choice and the local
 * guest onboarding flag, then signs out so the onboarding guard routes back to /welcome. Vault items are untouched.
 */
export async function resetWelcomeFlow(db: SQLiteDatabase, signedIn: boolean): Promise<void> {
  setLocalOnly(false);
  await setLocalOnboarding(db, LOCAL_PROFILE_ID, false);
  if (signedIn) {
    try {
      await signOut();
    } catch {
      // The local flags are already reset; the guard still returns to welcome on the next signed-out frame.
    }
  }
}
