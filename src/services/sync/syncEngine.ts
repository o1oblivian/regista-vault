import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { SQLiteDatabase } from 'expo-sqlite';

import { ENV } from '@/config/env';
import { dbFirst, dbRun } from '@/db/query';
import { enforceSampleDismissal } from '@/db/repositories/sampleItems';

import { getSupabase } from '../supabase/client';
import {
  SYNCED_TABLES,
  applyPulledChanges,
  collectLocalChanges,
  PUSH_OVERLAP_MS,
  fromRemoteChanges,
  isCategoryConstraintError,
  normalizeOutgoingCategories,
  readCursor,
  readPushCursor,
  toRemoteChanges,
  withoutUnmigratedCategories,
  writeCursor,
  writePushCursor,
  type PullResult,
  type SyncChanges,
  type SyncResult,
} from './syncChanges';
import { downloadSharedFiles, shareOutgoingFiles } from './syncMedia';
import { planDownloads, mergeBackfill } from './syncMediaPlan';

export { SYNCED_TABLES } from './syncChanges';
export type { PullResult, SyncChanges, SyncResult, SyncedTable, TableChanges } from './syncChanges';

/**
 * Workspace sync. It follows the pull-then-push contract of WatermelonDB's `synchronize()` (this app stores data
 * in expo-sqlite, not WatermelonDB, so the same steps are written out directly):
 *
 *   1. Collect what changed on this device since the last sync.
 *   2. `pullChanges`: ask Supabase for what changed in the workspace since `last_pulled_at`, and apply it.
 *   3. `pushChanges`: send the collected local changes.
 *
 * Both calls go to the Supabase RPC functions `pull_workspace_changes` and `push_workspace_changes`, defined in
 * `supabase/migrations/0003_workspaces_sync.sql`. Until that migration is run on the project the call fails and
 * `syncWorkspace` reports it, with no change made on this device. Photos, receipts and other documents are
 * uploaded to the household's shared folder and fetched onto the other phones in the same sync.
 *
 * The project URL and key default to `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` (read in
 * `src/config/env.ts`) when they are not passed in.
 */

/** A Supabase client for the given project, signed in as the current user when there is a session. */
async function rpcClient(supabaseUrl: string, anonKey: string): Promise<SupabaseClient> {
  const token = (await getSupabase()?.auth.getSession())?.data.session?.access_token;
  return createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: token ? { headers: { Authorization: `Bearer ${token}` } } : undefined,
  });
}

/** Asks the server for everything that changed in the workspace after `lastPulledAt` (epoch ms). */
export async function pullChanges(client: SupabaseClient, workspaceId: string, lastPulledAt: number): Promise<PullResult> {
  const { data, error } = await client.rpc('pull_workspace_changes', {
    workspace_id: workspaceId,
    last_pulled_at: lastPulledAt,
  });
  if (error) throw error;
  const result = data as Partial<PullResult> | null;
  return { changes: fromRemoteChanges(result?.changes), timestamp: Number(result?.timestamp ?? Date.now()) };
}

/** Sends this device's changes, under the server's table names. Last write wins per row, by `updated_at`. */
export async function pushChanges(client: SupabaseClient, workspaceId: string, changes: SyncChanges): Promise<void> {
  const { error } = await client.rpc('push_workspace_changes', {
    workspace_id: workspaceId,
    changes: toRemoteChanges(changes),
  });
  if (error) throw error;
}

/**
 * Pushes, and if the server refuses a category it does not know yet (migration 0018 not run), pushes everything
 * else and reports how many items were held back. Any other error is thrown as usual.
 */
async function pushAllowingForOldServer(client: SupabaseClient, workspaceId: string, changes: SyncChanges): Promise<number> {
  try {
    await pushChanges(client, workspaceId, changes);
    return 0;
  } catch (error) {
    if (!isCategoryConstraintError(error)) throw error;
    const { changes: accepted, held } = withoutUnmigratedCategories(changes);
    // Nothing to hold back means the category problem is something else; surface it.
    if (held === 0) throw error;
    console.warn(
      `Sync held back ${held} item(s) in a category the server does not accept yet. Run supabase/migrations/0018_asset_categories_electronics_accessories.sql, which also covers 0012_asset_categories.sql.`
    );
    await pushChanges(client, workspaceId, accepted);
    return held;
  }
}

const count = (changes: SyncChanges) =>
  SYNCED_TABLES.reduce((sum, table) => sum + changes[table].created.length + changes[table].updated.length + changes[table].deleted.length, 0);

/** True once migration 0013 has added the item photo and receipt path columns. Until then the pass keeps retrying. */
async function photoColumnReady(client: SupabaseClient): Promise<boolean> {
  const { error } = await client.from('assets').select('photo_storage_path').limit(1);
  if (!error) return true;
  return !/photo_storage_path/i.test(error.message);
}

/** Network trouble, as opposed to the server answering with an error. */
export function isOfflineError(error: unknown): boolean {
  const text = `${(error as { message?: string } | null)?.message ?? error}`.toLowerCase();
  return /network request failed|failed to fetch|fetch failed|timed out|timeout|offline|econn|enotfound|internet/.test(text);
}

/**
 * Syncs one workspace. Never throws: offline, missing project settings and server errors come back as a result,
 * and a failed sync leaves this device's data exactly as it was, so the app keeps working without a connection.
 * The cursors only move after a full pull and push, so a retry picks up where the last good sync ended. There are
 * two: the server's clock for what to pull, and this phone's clock for what to push (see `readPushCursor`).
 */
export async function syncWorkspace(
  db: SQLiteDatabase,
  workspaceId: string,
  supabaseUrl: string | undefined = ENV.supabaseUrl,
  anonKey: string | undefined = ENV.supabaseKey
): Promise<SyncResult> {
  if (!workspaceId || !supabaseUrl || !anonKey) {
    return { status: 'unavailable', message: 'Sync is not set up for this workspace.' };
  }
  try {
    const client = await rpcClient(supabaseUrl, anonKey);
    const startedAt = Date.now();
    const lastPulledAt = await readCursor(db, workspaceId);
    const collected = await collectLocalChanges(db, workspaceId, await readPushCursor(db, workspaceId));
    const { changes: outgoing, skipped } = normalizeOutgoingCategories(collected);
    if (skipped.length > 0) {
      // Ids and category labels only. Names, prices and serial numbers are never logged.
      console.warn(
        `Sync left out ${skipped.length} item(s) with a category it could not recognise`,
        skipped.slice(0, 5).map((item) => `${item.id}:${item.category}`)
      );
    }

    // The first sync after file sharing is switched on also sends the files already on this phone.
    // Later syncs only send what changed.
    const mediaKey = `sync.media_shared.${workspaceId}`;
    const mediaShared = await dbFirst<{ value: string }>(db, 'SELECT value FROM app_meta WHERE key = ?', [mediaKey]);
    let toShare = outgoing;
    if (!mediaShared) {
      const { changes: everything } = normalizeOutgoingCategories(await collectLocalChanges(db, workspaceId, 0));
      toShare = mergeBackfill(outgoing, everything);
    }

    // Files go up before the rows that name them, and come down after the rows exist to point at them.
    // A file that fails leaves the records to sync on their own.
    let outgoingWithFiles = toShare;
    try {
      outgoingWithFiles = await shareOutgoingFiles(db, workspaceId, toShare);
    } catch (error) {
      console.warn('Could not share files with the household', error);
    }
    const pulled = await pullChanges(client, workspaceId, lastPulledAt);
    const applied = await applyPulledChanges(db, workspaceId, pulled.changes);
    await enforceSampleDismissal(db);
    if (planDownloads(pulled.changes).length > 0) {
      try {
        await downloadSharedFiles(db, pulled.changes);
      } catch (error) {
        console.warn('Could not fetch shared files', error);
      }
    }
    const heldBack = await pushAllowingForOldServer(client, workspaceId, outgoingWithFiles);

    await writeCursor(db, workspaceId, pulled.timestamp);
    // Anything edited while this sync was in flight is newer than `startedAt` and goes out next time. Held-back
    // items stay ahead of the cursor too, so they are sent as soon as the server accepts their category.
    if (heldBack === 0) await writePushCursor(db, workspaceId, startedAt - PUSH_OVERLAP_MS);
    if (!mediaShared && heldBack === 0 && (await photoColumnReady(client))) {
      await dbRun(db, 'INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)', [mediaKey, '1']);
    }
    return { status: 'synced', pulled: applied, pushed: count(outgoingWithFiles), at: pulled.timestamp };
  } catch (error) {
    if (isOfflineError(error)) return { status: 'offline' };
    const message = error instanceof Error ? error.message : String((error as { message?: string })?.message ?? error);
    console.warn('Workspace sync failed', message);
    return { status: 'error', message };
  }
}
