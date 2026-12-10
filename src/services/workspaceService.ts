import type { SupabaseClient } from '@supabase/supabase-js';
import type { SQLiteDatabase } from 'expo-sqlite';

import { getActiveSubscription } from '@/db/repositories/subscriptions';
import { dbFirst, dbRun, dbTransaction } from '@/db/query';
import { findTier } from '@/services/subscriptionService';
import { UNLIMITED_SCREENS, type PlanGroup, type SubscriptionTierId } from '@/types/subscription';

/**
 * Which workspace this phone syncs into, and getting rows into it.
 *
 * A workspace is the household or business whose records are shared across devices. Signing in for the first time
 * creates one on the server (or finds the one this account already owns, on a new phone). Its id is then
 * remembered here, switched on as the "active" workspace so new rows are assigned to it automatically (see
 * migration v15), and every existing row is assigned to it once. Signing out switches it off again, so anything
 * added while signed out stays on this phone until the next sign-in.
 */

const ACTIVE_KEY = 'sync.active_workspace';
const accountKey = (userId: string) => `sync.workspace.${userId}`;
const planKey = (workspaceId: string) => `sync.plan.${workspaceId}`;

export interface WorkspacePlan {
  type: PlanGroup;
  planTier: 'solo' | 'duo' | 'fleet';
  maxSeats: number;
}

/** The server side of workspace lookup, kept narrow so it can be replaced in tests. */
export interface WorkspaceRemote {
  /** Workspaces this user belongs to, oldest first. */
  memberships(userId: string): Promise<{ workspaceId: string; role: string }[]>;
  createWorkspace(input: { name: string; ownerId: string } & WorkspacePlan): Promise<string>;
  updatePlan(workspaceId: string, plan: WorkspacePlan): Promise<void>;
}

export function supabaseWorkspaceRemote(client: SupabaseClient): WorkspaceRemote {
  return {
    async memberships(userId) {
      const { data, error } = await client
        .from('workspace_members')
        .select('workspace_id, role')
        .eq('user_id', userId)
        .order('joined_at', { ascending: true });
      if (error) throw error;
      return (data ?? []).map((row) => ({ workspaceId: String(row.workspace_id), role: String(row.role) }));
    },
    async createWorkspace({ name, ownerId, type, planTier, maxSeats }) {
      const { data, error } = await client
        .from('workspaces')
        .insert({ name, owner_id: ownerId, type, plan_tier: planTier, max_seats: maxSeats })
        .select('id')
        .single();
      if (error) throw error;
      return String(data.id);
    },
    async updatePlan(workspaceId, { type, planTier, maxSeats }) {
      // Only the owner's update takes effect; for anyone else row level security matches no rows, which is fine.
      const { error } = await client.from('workspaces').update({ type, plan_tier: planTier, max_seats: maxSeats }).eq('id', workspaceId);
      if (error) throw error;
    },
  };
}

/** Seats and tier name for a plan: Solo has 1, Duo 2, Fleet is unlimited (stored as 999). */
export function planFromSubscription(tierId: SubscriptionTierId | null, fallbackType: PlanGroup): WorkspacePlan {
  if (!tierId) return { type: fallbackType, planTier: 'solo', maxSeats: 1 };
  const tier = findTier(tierId);
  const maxSeats = tier.maxScreens === UNLIMITED_SCREENS ? 999 : Math.max(1, tier.maxScreens);
  return { type: tier.group, planTier: maxSeats === 1 ? 'solo' : maxSeats === 2 ? 'duo' : 'fleet', maxSeats };
}

/** The plan this account is on right now. No subscription is a residential solo plan, whatever was saved in Settings. */
export async function currentPlan(db: SQLiteDatabase, ownerId: string): Promise<WorkspacePlan> {
  const subscription = await getActiveSubscription(db, ownerId);
  return planFromSubscription(subscription?.tierId ?? null, 'residential');
}

async function getMeta(db: SQLiteDatabase, key: string): Promise<string | null> {
  return (await dbFirst<{ value: string }>(db, 'SELECT value FROM app_meta WHERE key = ?', [key]))?.value ?? null;
}

async function setMeta(db: SQLiteDatabase, key: string, value: string): Promise<void> {
  await dbRun(db, 'INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)', [key, value]);
}

/** The workspace new rows are currently being assigned to, or null when nobody is signed in. */
export function activeWorkspaceId(db: SQLiteDatabase): Promise<string | null> {
  return getMeta(db, ACTIVE_KEY);
}

/**
 * Switches `workspaceId` on and assigns every existing row that has no workspace to it. Sample and demo items are
 * skipped, and a document or service record is only assigned along with its item. Safe to run again.
 * Assigning a row bumps its `updated_at` (a trigger does that), which is what makes the next sync upload it.
 */
export async function assignWorkspace(db: SQLiteDatabase, workspaceId: string, ownerId?: string): Promise<void> {
  // With an account, unowned rows are only picked up by the account that already owns this phone's unowned rows.
  // Another account signing in must not be handed them. Callers that omit the account keep the original behaviour.
  const ownRows = ownerId
    ? `AND (
         owner_id = ?
         OR (
           owner_id IS NULL AND (
             (SELECT value FROM app_meta WHERE key = 'account.null_owner') IS NULL
             OR (SELECT value FROM app_meta WHERE key = 'account.null_owner') = ?
           )
         )
       )`
    : '';
  await dbTransaction(db, async () => {
    await setMeta(db, ACTIVE_KEY, workspaceId);
    await dbRun(
      db,
      `UPDATE assets SET workspace_id = ?
       WHERE workspace_id IS NULL AND id NOT LIKE 'demo-%' AND id NOT LIKE 'seed-%'
       ${ownRows}`,
      ownerId ? [workspaceId, ownerId, ownerId] : [workspaceId]
    );
    await dbRun(
      db,
      `UPDATE documents SET workspace_id = CASE
         WHEN asset_id IS NULL THEN ? ELSE (SELECT a.workspace_id FROM assets a WHERE a.id = documents.asset_id) END
       WHERE workspace_id IS NULL
         AND (asset_id IS NULL OR (SELECT a.workspace_id FROM assets a WHERE a.id = documents.asset_id) IS NOT NULL)
         ${ownRows}`,
      ownerId ? [workspaceId, ownerId, ownerId] : [workspaceId]
    );
    await dbRun(
      db,
      `UPDATE maintenance_records SET workspace_id = (SELECT a.workspace_id FROM assets a WHERE a.id = maintenance_records.asset_id)
       WHERE workspace_id IS NULL
         AND (SELECT a.workspace_id FROM assets a WHERE a.id = maintenance_records.asset_id) IS NOT NULL`
    );
  });
}

/** Stops assigning new rows to a workspace (on sign-out). Rows already assigned keep their workspace. */
export async function deactivateWorkspace(db: SQLiteDatabase): Promise<void> {
  await dbRun(db, 'DELETE FROM app_meta WHERE key = ?', [ACTIVE_KEY]);
}

/** Forgets which workspace belongs to this account, so the next sync looks it up again. */
export async function forgetWorkspace(db: SQLiteDatabase, userId: string): Promise<void> {
  await dbRun(db, 'DELETE FROM app_meta WHERE key = ?', [accountKey(userId)]);
}

/**
 * Points this account at a household it just joined, including when it already owns a different workspace.
 * Later syncs stay on that household ledger.
 */
export async function adoptWorkspace(db: SQLiteDatabase, userId: string, workspaceId: string): Promise<void> {
  await setMeta(db, accountKey(userId), workspaceId);
  await assignWorkspace(db, workspaceId, userId);
}

/**
 * Which workspace this phone should use. A partner or technician follows the household they joined, even when
 * this phone also created a personal workspace and remembers that one. An owner with no linked seat keeps the
 * workspace they already use, or the one they own on a new phone.
 */
export function preferredWorkspaceId(
  remembered: string | null,
  memberships: readonly { workspaceId: string; role: string }[],
): string | null {
  const guests = memberships.filter((member) => member.role === 'partner' || member.role === 'technician');
  if (guests.length > 0) {
    if (remembered && guests.some((member) => member.workspaceId === remembered)) return remembered;
    return guests[guests.length - 1].workspaceId;
  }
  if (remembered) return remembered;
  return (memberships.find((member) => member.role === 'owner') ?? memberships[0])?.workspaceId ?? null;
}

/**
 * The workspace to sync for this signed-in account, switched on and ready. A linked partner or technician is
 * put on that household. Otherwise: the one remembered on this phone, then one the account already owns, then a new one.
 */
export async function ensureWorkspace(
  db: SQLiteDatabase,
  remote: WorkspaceRemote,
  user: { id: string; email?: string; name?: string }
): Promise<string> {
  const remembered = await getMeta(db, accountKey(user.id));
  let memberships: { workspaceId: string; role: string }[] = [];
  try {
    memberships = await remote.memberships(user.id);
  } catch (error) {
    if (!remembered) throw error;
  }
  let workspaceId = preferredWorkspaceId(remembered, memberships);
  if (!workspaceId) {
    const plan = await currentPlan(db, user.id);
    const who = user.name?.trim() || user.email?.split('@')[0] || 'My';
    workspaceId = await remote.createWorkspace({ name: `${who}'s collection`, ownerId: user.id, ...plan });
    await setMeta(db, planKey(workspaceId), planSignature(plan));
  }
  await setMeta(db, accountKey(user.id), workspaceId);
  await assignWorkspace(db, workspaceId, user.id);
  return workspaceId;
}

const planSignature = (plan: WorkspacePlan) => `${plan.type}:${plan.planTier}:${plan.maxSeats}`;

/**
 * Whether this device may tell the server which plan it is on. A browser or Expo Go has no store receipt, and its
 * database starts empty, so "no subscription row" there means "unknown", not "this account is Solo". Publishing
 * that guess sets the household back to one seat and blocks an invite. A saved subscription, or a store that can
 * confirm there is none, is safe to publish.
 */
export function shouldPublishPlan(hasLocalSubscription: boolean, storeAvailable: boolean): boolean {
  return hasLocalSubscription || storeAvailable;
}

/**
 * Tells the server about a plan change (for example Solo to Duo, which opens a second seat). Does nothing when
 * the plan is the one already sent. Failures are returned, not thrown: a stale seat count must not stop syncing.
 */
export async function syncWorkspacePlan(
  db: SQLiteDatabase,
  remote: WorkspaceRemote,
  workspaceId: string,
  ownerId: string
): Promise<void> {
  const plan = await currentPlan(db, ownerId);
  const signature = planSignature(plan);
  if ((await getMeta(db, planKey(workspaceId))) === signature) return;
  await remote.updatePlan(workspaceId, plan);
  await setMeta(db, planKey(workspaceId), signature);
}
