/**
 * What the last backup check found, as a tiny store, so the Settings card, the backup rows and anything else that
 * shows backup state agree and update together. No React or network in here, so it is tested directly.
 */

import { createListeners } from '@/lib/listeners';

export interface BackupStatusState {
  /** Whose backup this describes, so one account's answer is never shown for another. */
  userId: string | null;
  /** Epoch ms of the last backup. null when there is none, undefined while that is being checked. */
  lastBackupAt: number | null | undefined;
  /** Why the check or the last backup failed. */
  problem: string | null;
  /** A backup is running right now. */
  busy: boolean;
}

const EMPTY: BackupStatusState = { userId: null, lastBackupAt: undefined, problem: null, busy: false };

let state: BackupStatusState = EMPTY;
const changes = createListeners();

export const getBackupStatus = (): BackupStatusState => state;

export function setBackupStatus(patch: Partial<BackupStatusState>): void {
  const next = { ...state, ...patch };
  if (
    next.userId === state.userId &&
    next.lastBackupAt === state.lastBackupAt &&
    next.problem === state.problem &&
    next.busy === state.busy
  ) {
    return;
  }
  state = next;
  changes.notify();
}

/** Forgets everything, for sign-out and for a different account. */
export function resetBackupStatus(userId: string | null = null): void {
  setBackupStatus({ ...EMPTY, userId });
}

export const subscribeBackupStatus = changes.subscribe;

/**
 * The state as `userId` should see it: while the store holds another account's answer (or none yet) this is the
 * "still checking" state, and for nobody signed in it is "no backup".
 */
export function backupStatusFor(current: BackupStatusState, userId: string | null): BackupStatusState {
  if (userId === null) return { ...EMPTY, lastBackupAt: null };
  return current.userId === userId ? current : { ...EMPTY, userId };
}
