import Constants from 'expo-constants';
import * as Device from 'expo-device';
import { Platform } from 'react-native';

import { formatDiagnostics, platformLabel, ticketRef } from '@/features/settings/supportContact';
import { getSupabase } from '@/services/supabase/client';

/** Whether a message can be sent from this build. Support messages go through the server, never to an address in the app. */
export function supportAvailable(): boolean {
  return getSupabase() !== null;
}

/**
 * Sends a support message with the app version, platform, OS version and account id attached, and returns its
 * reference (RG-1042), or undefined if the server did not give one. Throws a readable message on failure.
 */
export async function sendSupportMessage(input: { message: string; replyEmail: string; userId?: string }): Promise<string | undefined> {
  const client = getSupabase();
  if (!client) throw new Error('Support messages are not available in this build.');

  const { data, error } = await client.rpc('submit_support_request', {
    p_message: input.message.trim(),
    p_reply_email: input.replyEmail.trim(),
    p_diagnostics: formatDiagnostics({
      appVersion: Constants.expoConfig?.version ?? 'unknown',
      platform: platformLabel(Platform.OS),
      osVersion: Device.osVersion ?? String(Platform.Version),
      userId: input.userId,
    }),
  });
  if (!error) return typeof data === 'number' ? ticketRef(data) : undefined;

  const detail = typeof error.message === 'string' ? error.message : '';
  // The function's own messages are written for people; anything else (no network, function not installed yet) is not.
  if (/little more|too long|reply to|too many/i.test(detail)) throw new Error(detail);
  throw new Error('We could not send that just now. Check your connection and try again.');
}