import { useSyncExternalStore } from 'react';

import { getSyncState, subscribeSyncState, type SyncState } from '@/services/sync/syncStatus';

/** The sync loop's current state; re-renders when it changes. */
export function useSyncStatus(): SyncState {
  return useSyncExternalStore(subscribeSyncState, getSyncState, getSyncState);
}
