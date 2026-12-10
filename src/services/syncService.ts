import type { SQLiteDatabase } from 'expo-sqlite';

import { getActiveSubscription } from '@/db/repositories/subscriptions';
import { purchasesAvailable } from '@/services/purchases/purchasesService';
import { getSupabase } from '@/services/supabase/client';
import { isOfflineError, syncWorkspace, type SyncResult } from '@/services/syncEngine';
import { setSyncState } from '@/services/syncStatus';
import {
  ensureWorkspace,
  forgetWorkspace,
  shouldPublishPlan,
  supabaseWorkspaceRemote,
  syncWorkspacePlan,
} from '@/services/workspaceService';

/**
 * One full sync for the signed-in account: find or create its workspace, assign this phone's rows to it, tell the
 * server about the current plan, then pull and push. Never throws, and only one runs at a time: a second call
 * while one is in flight gets that same run's result.
 */

export interface SyncUser {
  id: string;
  email?: string;
  name?: string;
}

let inFlight: Promise<SyncResult> | null = null;
let failures = 0;
let finishedAt = 0;

export const isSyncRunning = (): boolean => inFlight !== null;
/** How many syncs in a row have failed; resets on a success. The loop uses it to back off. */
export const consecutiveSyncFailures = (): number => failures;
/** When the last run ended (epoch ms), so edits made by the sync itself are not mistaken for the user's. */
export const lastSyncFinishedAt = (): number => finishedAt;

const warn = (error: unknown) => console.warn('Could not update the workspace plan', error);

async function run(db: SQLiteDatabase, user: SyncUser): Promise<SyncResult> {
  const client = getSupabase();
  if (!client) {
    setSyncState({ phase: 'disabled', message: null });
    return { status: 'unavailable', message: 'Sync is not set up.' };
  }
  setSyncState({ phase: 'syncing', message: null });
  try {
    const remote = supabaseWorkspaceRemote(client);
    const workspaceId = await ensureWorkspace(db, remote, user);
    if (shouldPublishPlan((await getActiveSubscription(db, user.id)) !== null, purchasesAvailable())) {
      await syncWorkspacePlan(db, remote, workspaceId, user.id).catch(warn);
    }
    const result = await syncWorkspace(db, workspaceId);
    // The account was removed from that workspace: forget it so the next run looks it up again.
    if (result.status === 'error' && /not a member/i.test(result.message)) await forgetWorkspace(db, user.id);
    return result;
  } catch (error) {
    if (isOfflineError(error)) return { status: 'offline' };
    const message = error instanceof Error ? error.message : String((error as { message?: string })?.message ?? error);
    console.warn('Workspace setup failed', message);
    return { status: 'error', message };
  }
}

function record(result: SyncResult): void {
  switch (result.status) {
    case 'synced':
      failures = 0;
      setSyncState({ phase: 'synced', lastSyncedAt: Date.now(), message: null });
      break;
    case 'offline':
      failures += 1;
      setSyncState({ phase: 'offline', message: null });
      break;
    case 'unavailable':
      setSyncState({ phase: 'disabled', message: null });
      break;
    case 'error':
      failures += 1;
      setSyncState({ phase: 'error', message: result.message.slice(0, 140) });
      break;
  }
}

export function runSync(db: SQLiteDatabase, user: SyncUser): Promise<SyncResult> {
  if (inFlight) return inFlight;
  const current = run(db, user)
    .then((result) => {
      record(result);
      return result;
    })
    .finally(() => {
      finishedAt = Date.now();
      inFlight = null;
    });
  inFlight = current;
  return current;
}
