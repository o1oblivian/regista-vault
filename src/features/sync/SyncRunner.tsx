import { addDatabaseChangeListener, useSQLiteContext } from 'expo-sqlite';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { activateAccount } from '@/db/accountScope';
import { enforceSampleDismissal } from '@/db/repositories/sampleItems';
import { useAutoSync } from '@/db/hooks';
import { planHasLiveSync } from '@/domain/subscription/liveSync';
import { useAuth } from '@/features/auth/AuthContext';
import {
  clearHouseholdEntitlement,
  refreshHouseholdEntitlement,
} from '@/features/subscription/householdEntitlementStore';
import { useEffectiveTierId } from '@/features/subscription/usePlan';
import { SYNCED_TABLES } from '@/services/sync/syncChanges';
import { consecutiveSyncFailures, isSyncRunning, lastSyncFinishedAt, runSync } from '@/services/sync/syncService';
import {
  SYNC_EDIT_DEBOUNCE_MS,
  SYNC_MIN_GAP_MS,
  nextSyncDelay,
  setSyncState,
} from '@/services/sync/syncStatus';
import { deactivateWorkspace } from '@/services/sync/workspaceService';

const warn = (error: unknown) => console.warn('Could not switch sync off', error);
const isSyncedTable = (name: string) => (SYNCED_TABLES as readonly string[]).includes(name);

/**
 * Renders nothing. Runs the background sync loop while someone is signed in on a multi-seat plan (Residential
 * Duo or Commercial Fleet) and live sync is on in Settings:
 *  - once on sign-in (which also creates or finds the workspace and assigns this phone's rows to it);
 *  - every couple of minutes while the app is open, backing off after failures;
 *  - when the app comes back to the foreground;
 *  - a few seconds after the owner stops editing items, documents or service records;
 *  - once more as the app goes to the background, to push the latest edits.
 * Signing out switches new rows back to "this phone only". Offline is normal: a failed run keeps everything on the
 * phone and the loop tries again later.
 */
export function SyncRunner() {
  const db = useSQLiteContext();
  const { status, user } = useAuth();
  const { data: autoSync } = useAutoSync();
  const liveSync = planHasLiveSync(useEffectiveTierId());
  const userId = user?.id ?? null;
  const email = user?.email;
  const name = user?.name;

  useEffect(() => {
    if (status === 'loading') return;
    if (status !== 'signedIn' || !userId) {
      clearHouseholdEntitlement();
      return;
    }
    void refreshHouseholdEntitlement(userId);
  }, [status, userId]);

  useEffect(() => {
    if (status === 'loading') return;
    let active = true;
    const signedInId = status === 'signedIn' ? userId : null;

    // Scope lists to this account even when auto sync is off, and before a sync can assign rows.
    const ready = (async () => {
      await activateAccount(db, signedInId);
      await enforceSampleDismissal(db);
      if (!active) return;
      if (!signedInId) {
        await deactivateWorkspace(db);
        setSyncState({ phase: 'disabled', lastSyncedAt: null, message: null });
      }
    })().catch(warn);

    // A single-seat plan, or live sync switched off, runs nothing by itself. `undefined` on the switch means
    // the saved choice has not been read yet, so wait for it rather than starting and stopping.
    if (!signedInId || !liveSync || autoSync !== true) {
      return () => {
        active = false;
      };
    }

    const syncUser = { id: signedInId, email, name };
    let timer: ReturnType<typeof setTimeout> | undefined;
    let debounce: ReturnType<typeof setTimeout> | undefined;
    let lastStart = 0;

    function schedule() {
      clearTimeout(timer);
      if (!active || AppState.currentState !== 'active') return;
      timer = setTimeout(() => attempt(false), nextSyncDelay(consecutiveSyncFailures()));
    }

    /** Starts a sync unless one ran moments ago (`force` skips that check); then plans the next one. */
    function attempt(force: boolean) {
      void ready.then(() => {
        if (!active) return;
        if (!force && Date.now() - lastStart < SYNC_MIN_GAP_MS) return;
        lastStart = Date.now();
        void runSync(db, syncUser).finally(schedule);
      });
    }

    attempt(true);

    const appState = AppState.addEventListener('change', (next) => {
      if (next === 'active') attempt(false);
      else {
        clearTimeout(timer);
        attempt(true);
      }
    });

    // `enableChangeListener` is on for the database (see the root layout). The sync's own writes are ignored: they
    // arrive while it runs, or in the moment after.
    const changes = addDatabaseChangeListener(({ tableName }) => {
      if (!isSyncedTable(tableName) || isSyncRunning() || Date.now() - lastSyncFinishedAt() < 1500) return;
      clearTimeout(debounce);
      debounce = setTimeout(() => attempt(false), SYNC_EDIT_DEBOUNCE_MS);
    });

    return () => {
      active = false;
      clearTimeout(timer);
      clearTimeout(debounce);
      appState.remove();
      changes.remove();
    };
  }, [db, status, userId, email, name, autoSync, liveSync]);

  return null;
}
