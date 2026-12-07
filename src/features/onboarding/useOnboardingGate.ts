import { useSQLiteContext, type SQLiteDatabase } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';

import { isSupabaseConfigured } from '@/config/env';
import { useLiveQuery } from '@/db/useLiveQuery';
import { ensureLocalProfile, getLocalProfile } from '@/db/repositories/profiles';
import { useAuth } from '@/features/auth/AuthContext';
import { setLocalOnly, useLocalOnly } from '@/features/auth/localOnly';
import { applyRemoteProfile, fetchRemoteProfile, markRemoteProfile } from '@/services/profileService';

import { decideGate, type OnboardingGate, type RemoteOnboarding } from './onboardingGate';

const warn = (error: unknown) => console.warn('Could not read the account profile', error);

/** Accounts whose completed profile was already sent to the server in this run. */
const pushedToServer = new Set<string>();

/**
 * Where the person stands: at the welcome screen, in setup, or free to use the app. `userId` is the signed-in
 * account being checked, or null.
 *
 * The phone's profile decides first. When it says the account is not complete (or has no row), the server is asked;
 * a completed account elsewhere is copied here with its answers, and a new account gets a local row that starts as not
 * completed. A completed account whose server copy is still missing is sent up again, so a failed write is never lost.
 */
export function useOnboardingGate(): { gate: OnboardingGate; userId: string | null } {
  const db = useSQLiteContext();
  const { status, user } = useAuth();
  const userId = status === 'signedIn' && user ? user.id : null;
  // Without accounts in this build there is nothing to sign in to, so the phone is simply used on its own.
  const localOnly = useLocalOnly() || !isSupabaseConfigured;

  // Signing in ends an earlier "continue without an account", so signing out later brings the welcome screen back.
  useEffect(() => {
    if (status === 'signedIn') setLocalOnly(false);
  }, [status]);

  // The answer carries the account it belongs to, so a value read for the previous account is never used for this one.
  const query = useCallback(
    async (database: SQLiteDatabase) => ({ owner: userId, profile: await getLocalProfile(database, userId ?? '') }),
    [userId]
  );
  const local = useLiveQuery(query, ['profiles']);
  const [remoteState, setRemoteState] = useState<{ userId: string; value: Exclude<RemoteOnboarding, 'pending'> } | null>(null);

  // If the phone's profile cannot be read at all, the server decides, rather than the app waiting on it forever.
  const localValue: boolean | null | undefined =
    userId === null
      ? null
      : local.data && local.data.owner === userId
        ? (local.data.profile?.completed ?? null)
        : local.error
          ? null
          : undefined;
  const localProfile = local.data && local.data.owner === userId ? local.data.profile : null;
  const needsServer = userId !== null && localValue !== undefined && localValue !== true;

  useEffect(() => {
    if (!userId || !needsServer) return;
    let active = true;
    void fetchRemoteProfile(userId)
      .then(async (remote) => {
        if (remote.state === 'completed') await applyRemoteProfile(db, userId, remote.fields);
        // Only a clear "not completed" from the server starts a local row. No answer leaves nothing saved, so the
        // next launch asks again.
        else if (remote.state === 'incomplete') await ensureLocalProfile(db, userId);
        if (active) setRemoteState({ userId, value: remote.state });
      })
      .catch((error: unknown) => {
        warn(error);
        if (active) setRemoteState({ userId, value: 'unknown' });
      });
    return () => {
      active = false;
    };
  }, [db, userId, needsServer]);

  useEffect(() => {
    if (!userId || !localProfile?.completed || pushedToServer.has(userId)) return;
    pushedToServer.add(userId);
    void markRemoteProfile(userId, localProfile.fields).then((ok) => {
      if (!ok) pushedToServer.delete(userId);
    });
  }, [userId, localProfile]);

  const remote: RemoteOnboarding = !needsServer
    ? 'unknown'
    : remoteState && remoteState.userId === userId
      ? remoteState.value
      : 'pending';

  const gate = decideGate({
    authReady: status !== 'loading',
    signedIn: userId !== null,
    localOnly,
    local: localValue,
    remote,
  });
  return { gate, userId };
}
