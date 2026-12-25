import * as LocalAuthentication from 'expo-local-authentication';

import { errorMessage } from '@/lib/errorMessage';
import { safeNative } from '@/lib/withTimeout';

/**
 * What the device can do to prove the owner is present.
 * - `biometric`: Face ID, Touch ID or a fingerprint is enrolled.
 * - `passcode`: only a PIN, pattern or password is set; the system prompt falls back to it.
 * - `none`: the device has no screen lock at all, so there is nothing to authenticate against.
 */
export type DeviceSecurity = 'biometric' | 'passcode' | 'none';

export async function getDeviceSecurity(): Promise<DeviceSecurity> {
  const result = await safeNative(() => LocalAuthentication.getEnrolledLevelAsync(), 'auth.enrolledLevel');
  if (!result.ok) return 'none';
  switch (result.data) {
    case LocalAuthentication.SecurityLevel.BIOMETRIC_STRONG:
    case LocalAuthentication.SecurityLevel.BIOMETRIC_WEAK:
      return 'biometric';
    case LocalAuthentication.SecurityLevel.SECRET:
      return 'passcode';
    default:
      return 'none';
  }
}

/**
 * True only when the phone answered and has no screen lock. A check that failed is not that answer: the Vault stays
 * locked, since opening it on an error would show what it hides.
 */
export async function deviceHasNoLock(): Promise<boolean> {
  const result = await safeNative(() => LocalAuthentication.getEnrolledLevelAsync(), 'auth.enrolledLevel');
  return result.ok && result.data === LocalAuthentication.SecurityLevel.NONE;
}

export type AuthOutcome = { ok: true } | { ok: false; reason: 'cancelled' | 'failed'; message: string };

const CANCEL_ERRORS: readonly string[] = ['user_cancel', 'app_cancel', 'system_cancel'];

const FAILURE_MESSAGES: Readonly<Record<string, string>> = {
  authentication_failed: 'That did not match. Try again.',
  lockout: 'Too many attempts. Wait a moment, or use your device passcode.',
  not_enrolled: 'No Face ID, fingerprint or passcode is set up on this device.',
  passcode_not_set: 'Set a device passcode first, then try again.',
  not_available: 'Biometric authentication is not available right now.',
  timeout: 'The request timed out. Try again.',
};

/**
 * Shows the system Face ID, fingerprint or passcode prompt. The prompt is interactive, so it is
 * deliberately not run under a timeout.
 */
export async function authenticate(promptMessage: string): Promise<AuthOutcome> {
  try {
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage,
      cancelLabel: 'Cancel',
    });
    if (result.success) return { ok: true };
    if (CANCEL_ERRORS.includes(result.error)) {
      return { ok: false, reason: 'cancelled', message: '' };
    }
    return {
      ok: false,
      reason: 'failed',
      message: FAILURE_MESSAGES[result.error] ?? 'Could not authenticate. Try again.',
    };
  } catch (error) {
    return { ok: false, reason: 'failed', message: errorMessage(error) };
  }
}

export const VAULT_PROMPT = 'Authenticate to access Regista Vault';

/**
 * Asks the person holding the phone to prove they are the owner before something hard to undo or that copies
 * everything out: deleting the account, restoring a backup, exporting the collection. A phone left unlocked
 * on a table should not be enough. A device with no screen lock cannot be asked, so it passes, as in the Vault.
 * `cancelled` is a quiet outcome (the person changed their mind); only `failed` carries a message to show.
 */
export async function confirmOwner(reason: string): Promise<AuthOutcome> {
  if ((await getDeviceSecurity()) === 'none') return { ok: true };
  return authenticate(reason);
}
