import * as LocalAuthentication from 'expo-local-authentication';

import { safeNative } from '@/lib/with-timeout';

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
    return { ok: false, reason: 'failed', message: error instanceof Error ? error.message : String(error) };
  }
}

export const VAULT_PROMPT = 'Authenticate to access Regista Vault';
