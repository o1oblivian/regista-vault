/**
 * What the sync loop is doing, as a tiny store the settings screen can watch, plus the loop's timing rules.
 * No React or network in here, so it is tested directly.
 */

export type SyncPhase = 'disabled' | 'idle' | 'syncing' | 'synced' | 'offline' | 'error';

export interface SyncState {
  phase: SyncPhase;
  /** When the last sync finished successfully (epoch ms), or null if none has this session. */
  lastSyncedAt: number | null;
  /** A short reason, shown for `error`. */
  message: string | null;
}

/** How often the loop syncs while the app is open and nothing has gone wrong. */
export const SYNC_INTERVAL_MS = 2 * 60 * 1000;
/** The longest the loop waits between tries after repeated failures. */
export const SYNC_MAX_BACKOFF_MS = 15 * 60 * 1000;
/** After a local edit, wait for this long without another edit before syncing, so a burst is one sync. */
export const SYNC_EDIT_DEBOUNCE_MS = 8 * 1000;
/** Foreground and edit triggers never sync more often than this. */
export const SYNC_MIN_GAP_MS = 15 * 1000;

/** The wait before the next scheduled sync: the normal interval, doubling after each failure up to a cap. */
export function nextSyncDelay(consecutiveFailures: number): number {
  if (consecutiveFailures <= 0) return SYNC_INTERVAL_MS;
  return Math.min(SYNC_INTERVAL_MS * 2 ** consecutiveFailures, SYNC_MAX_BACKOFF_MS);
}

let state: SyncState = { phase: 'disabled', lastSyncedAt: null, message: null };
const listeners = new Set<() => void>();

export const getSyncState = (): SyncState => state;

export function setSyncState(patch: Partial<SyncState>): void {
  const next = { ...state, ...patch };
  if (next.phase === state.phase && next.lastSyncedAt === state.lastSyncedAt && next.message === state.message) return;
  state = next;
  listeners.forEach((listener) => listener());
}

export function subscribeSyncState(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** One line for the settings screen. */
export function describeSync(current: SyncState, now: number): string {
  switch (current.phase) {
    case 'disabled':
      return 'Sync is off.';
    case 'syncing':
      return 'Syncing…';
    case 'offline':
      return 'You are offline. Changes are kept on this phone and will sync when you are back online.';
    case 'error':
      return `Sync hit a problem and will try again. ${current.message ?? ''}`.trim();
    case 'synced':
    case 'idle': {
      if (current.lastSyncedAt === null) return 'Waiting to sync.';
      const seconds = Math.max(0, Math.round((now - current.lastSyncedAt) / 1000));
      if (seconds < 45) return 'Synced just now.';
      const minutes = Math.round(seconds / 60);
      if (minutes < 60) return `Synced ${minutes} minute${minutes === 1 ? '' : 's'} ago.`;
      const hours = Math.round(minutes / 60);
      return `Synced ${hours} hour${hours === 1 ? '' : 's'} ago.`;
    }
  }
}
