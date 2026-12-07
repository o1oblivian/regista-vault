import type { User } from '@supabase/supabase-js';
import * as Linking from 'expo-linking';
import { Platform } from 'react-native';

import { isSupabaseConfigured } from '@/config/env';
import { friendlyAuthMessage, parseAuthRedirect } from '@/features/auth/authText';
import { optionalModule } from '@/lib/optionalModule';

import { getSupabase } from './supabase/client';

export type AuthResult =
  | { ok: true; needsConfirmation?: boolean }
  | { ok: false; message: string; cancelled?: boolean };

/** True once a Supabase project is configured. Until then every call explains that accounts are not on yet. */
export const ACCOUNTS_AVAILABLE = isSupabaseConfigured;

const NOT_CONFIGURED: AuthResult = {
  ok: false,
  message: 'Accounts are not switched on in this build yet. Your collection works fully without one.',
};
const CANCELLED: AuthResult = { ok: false, message: '', cancelled: true };

// Native-backed, so loaded lazily: a binary without them keeps working and only that sign-in route is hidden.
const getApple = optionalModule(
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  () => require('expo-apple-authentication') as typeof import('expo-apple-authentication')
);

function failure(error: unknown): AuthResult {
  const message = error instanceof Error ? error.message : String(error);
  return { ok: false, message: friendlyAuthMessage(message) };
}

export async function signIn(email: string, password: string): Promise<AuthResult> {
  const supabase = getSupabase();
  if (!supabase) return NOT_CONFIGURED;
  try {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return error ? failure(error) : { ok: true };
  } catch (error) {
    return failure(error);
  }
}

export async function signUp(name: string, email: string, password: string): Promise<AuthResult> {
  const supabase = getSupabase();
  if (!supabase) return NOT_CONFIGURED;
  try {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { full_name: name }, emailRedirectTo: Linking.createURL('auth/callback') },
    });
    if (error) return failure(error);
    // With email confirmation on, there is no session until the link in the email is opened.
    return { ok: true, needsConfirmation: data.session === null };
  } catch (error) {
    return failure(error);
  }
}

export async function sendPasswordReset(email: string): Promise<AuthResult> {
  const supabase = getSupabase();
  if (!supabase) return NOT_CONFIGURED;
  try {
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: Linking.createURL('auth/callback') });
    return error ? failure(error) : { ok: true };
  } catch (error) {
    return failure(error);
  }
}

export async function signOut(): Promise<void> {
  await getSupabase()?.auth.signOut();
}

/** Whether the "Sign in with Apple" button should be offered on this device. */
export async function isAppleSignInAvailable(): Promise<boolean> {
  if (Platform.OS !== 'ios' || !ACCOUNTS_AVAILABLE) return false;
  try {
    return (await getApple()?.isAvailableAsync()) ?? false;
  } catch {
    return false;
  }
}

export async function signInWithApple(): Promise<AuthResult> {
  const supabase = getSupabase();
  const Apple = getApple();
  if (!supabase) return NOT_CONFIGURED;
  if (!Apple) return { ok: false, message: 'Sign in with Apple is not available in this build.' };

  try {
    const credential = await Apple.signInAsync({
      requestedScopes: [Apple.AppleAuthenticationScope.FULL_NAME, Apple.AppleAuthenticationScope.EMAIL],
    });
    if (!credential.identityToken) return { ok: false, message: 'Apple did not return a sign-in token. Try again.' };

    const { error } = await supabase.auth.signInWithIdToken({ provider: 'apple', token: credential.identityToken });
    if (error) return failure(error);

    // Apple only shares the name the first time, so keep it now.
    const name = [credential.fullName?.givenName, credential.fullName?.familyName].filter(Boolean).join(' ');
    if (name) await supabase.auth.updateUser({ data: { full_name: name } });
    return { ok: true };
  } catch (error) {
    if ((error as { code?: string }).code === 'ERR_REQUEST_CANCELED') return CANCELLED;
    return failure(error);
  }
}

/**
 * Turns the address Supabase sends people back to (the email confirmation link, the password reset link)
 * into a signed-in session. `recovery` is true for a password reset, which then needs a new password.
 */
export async function completeAuthLink(url: string): Promise<AuthResult & { recovery?: boolean }> {
  const supabase = getSupabase();
  if (!supabase) return NOT_CONFIGURED;
  try {
    const { accessToken, refreshToken, code, type } = parseAuthRedirect(url);
    const recovery = type === 'recovery';
    if (accessToken && refreshToken) {
      const { error } = await supabase.auth.setSession({ access_token: accessToken, refresh_token: refreshToken });
      return error ? failure(error) : { ok: true, recovery };
    }
    if (code) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      return error ? failure(error) : { ok: true, recovery };
    }
    return { ok: false, message: 'That link did not sign you in. Request a new one and try again.' };
  } catch (error) {
    return failure(error);
  }
}

/** Sets a new password for the signed-in account (the last step of a password reset). */
export async function updatePassword(password: string): Promise<AuthResult> {
  const supabase = getSupabase();
  if (!supabase) return NOT_CONFIGURED;
  try {
    const { error } = await supabase.auth.updateUser({ password });
    return error ? failure(error) : { ok: true };
  } catch (error) {
    return failure(error);
  }
}

/**
 * Deletes the signed-in account and its cloud backup through the `delete-account` edge function (the client
 * cannot delete users itself). Nothing on this device is touched. Required by the App Store for any app that
 * lets people create an account.
 */
export async function deleteAccount(): Promise<AuthResult> {
  const supabase = getSupabase();
  if (!supabase) return NOT_CONFIGURED;
  try {
    const { error } = await supabase.functions.invoke('delete-account', { method: 'POST' });
    if (error) return { ok: false, message: await deleteFailureMessage(error) };
    // The account is gone, so there is no server session left to end; clear this device's copy only.
    await supabase.auth.signOut({ scope: 'local' });
    return { ok: true };
  } catch (error) {
    return failure(error);
  }
}

/** Says why the delete failed, in words a person can act on, rather than the library's generic "non-2xx". */
async function deleteFailureMessage(error: unknown): Promise<string> {
  const name = (error as { name?: string } | null)?.name;
  const response = (error as { context?: unknown } | null)?.context;

  if (name === 'FunctionsHttpError' && response instanceof Response) {
    if (response.status === 404) {
      return 'The delete service is not set up on the server yet, so nothing was deleted. Your account is unchanged.';
    }
    if (response.status === 401) return 'Your sign-in has expired. Sign out, sign in again, then retry.';
    try {
      const body = (await response.clone().json()) as { error?: unknown };
      if (typeof body.error === 'string' && body.error) return body.error;
    } catch {
      // Not JSON: fall through to the generic message.
    }
    return 'The server could not delete the account. Nothing was deleted. Try again in a moment.';
  }
  if (name === 'FunctionsFetchError' || name === 'FunctionsRelayError') {
    return 'Could not reach the server, so nothing was deleted. Check your connection and try again.';
  }
  return friendlyAuthMessage(error instanceof Error ? error.message : String(error));
}

export type AccountUser = Pick<User, 'id' | 'email'> & { name?: string };
