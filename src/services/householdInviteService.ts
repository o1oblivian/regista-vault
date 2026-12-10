import type { SQLiteDatabase } from 'expo-sqlite';

import { redemptionIsInactive, type InviteRole } from '@/features/household/inviteMessage';
import { inviteRpcArgs } from '@/services/inviteTarget';
import { coveringTierId } from '@/features/subscription/householdEntitlement';
import { syncInheritedSubscription } from '@/features/subscription/inheritedPlan';
import { cacheHousehold } from '@/services/householdCache';
import { getSupabase } from '@/services/supabase/client';
import { syncWorkspace } from '@/services/syncEngine';
import { adoptWorkspace, forgetWorkspace } from '@/services/workspaceService';

export type { InviteRole };

export interface StoredInvite {
  code: string;
  workspaceId: string;
  workspaceName: string;
  maxLinked: number;
  seatsUsed: number;
}

export interface RedeemedInvite extends StoredInvite {
  role: string;
  alreadyMember: boolean;
}

export interface HouseholdMember {
  userId: string;
  role: string;
  deviceName: string;
  displayName: string;
  /** Account email, used when this member has no display name. Empty when the server did not return one. */
  email: string;
  /** When this member joined, as returned by the server. */
  joinedAt?: string;
}

export interface HouseholdSnapshot {
  workspaceId: string;
  name: string;
  maxLinked: number;
  /** `residential` or `industrial`, as stored on the workspace. */
  planType: string;
  /** `solo`, `duo` or `fleet`, as stored on the workspace. */
  planTier: string;
  members: HouseholdMember[];
}

function failureMessage(error: unknown): string {
  if (error && typeof error === 'object' && 'message' in error && typeof error.message === 'string') {
    return error.message;
  }
  return error instanceof Error ? error.message : String(error);
}

function requireClient() {
  const client = getSupabase();
  if (!client) throw new Error('Sign in is not available in this build.');
  return client;
}

export type InviteRedemption = 'active' | 'inactive' | 'unconfigured';

/**
 * Whether the server can look up and redeem an invite. A short code is used so this check cannot join a
 * household. "Inactive" means the redeem function is not on the server yet.
 */
export async function inviteRedemptionStatus(): Promise<InviteRedemption> {
  const client = getSupabase();
  if (!client) return 'unconfigured';
  const { error } = await client.rpc('redeem_household_invite', {
    p_code: '00000',
    p_device_name: '',
    p_display_name: '',
  });
  if (!error) return 'active';
  return redemptionIsInactive(failureMessage(error)) ? 'inactive' : 'active';
}

interface InviteRpcRow {
  code: string;
  workspace_id: string;
  workspace_name: string;
  max_linked: number;
  seats_used: number;
}

function asInvite(row: InviteRpcRow | undefined): StoredInvite {
  if (!row?.code || !row.workspace_id) throw new Error('The household invite did not come back from the server.');
  return {
    code: String(row.code),
    workspaceId: String(row.workspace_id),
    workspaceName: String(row.workspace_name ?? ''),
    maxLinked: Number(row.max_linked),
    seatsUsed: Number(row.seats_used),
  };
}

export { inviteRpcArgs } from '@/services/inviteTarget';

/**
 * Saves `code` against the owner's active household. An open code for the same role on that household is reused,
 * so sharing again does not discard a code someone already has. Tries a fresh code when the first one collides.
 */
export async function publishInvite(
  role: InviteRole,
  nextCode: () => string,
  workspaceId: string,
): Promise<StoredInvite> {
  if (!workspaceId) {
    throw new Error('Open Regista while signed in once so your household exists, then share the code.');
  }
  const client = requireClient();
  let last: unknown;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const code = nextCode();
    const { data, error } = await client.rpc('create_household_invite', inviteRpcArgs(code, role, workspaceId));
    if (!error) return asInvite((Array.isArray(data) ? data[0] : data) as InviteRpcRow | undefined);
    last = error;
    if (!/already in use/i.test(failureMessage(error))) throw new Error(failureMessage(error));
  }
  throw new Error(failureMessage(last));
}

/** Joins the signed-in account to the household for `code`. A full household is an error, not a local plan. */
export async function redeemInvite(code: string, deviceName: string, displayName: string): Promise<RedeemedInvite> {
  const client = requireClient();
  const { data, error } = await client.rpc('redeem_household_invite', {
    p_code: code,
    p_device_name: deviceName,
    p_display_name: displayName,
  });
  if (error) throw new Error(failureMessage(error));
  const row = (Array.isArray(data) ? data[0] : data) as (InviteRpcRow & { role?: string; already_member?: boolean }) | undefined;
  const invite = asInvite(row);
  return {
    ...invite,
    role: String(row?.role ?? 'partner'),
    alreadyMember: row?.already_member === true,
  };
}

interface MemberRow {
  user_id: string;
  role: string;
  device_name: string | null;
  display_name?: string | null;
  email?: string | null;
  joined_at?: string | null;
}

export interface MemberPlan {
  workspaceId: string;
  role: string;
  planType: string;
  planTier: string;
  maxLinked: number;
}

/** Every household this account belongs to, with the plan stored on that household. */
export async function loadMemberPlans(userId: string): Promise<MemberPlan[]> {
  const client = requireClient();
  const { data, error } = await client
    .from('workspace_members')
    .select('workspace_id, role, workspaces(type, plan_tier, max_seats)')
    .eq('user_id', userId);
  if (error) throw new Error(failureMessage(error));
  return (data ?? []).flatMap((row) => {
    const workspace = Array.isArray(row.workspaces) ? row.workspaces[0] : row.workspaces;
    if (!workspace || !row.workspace_id) return [];
    return [{
      workspaceId: String(row.workspace_id),
      role: String(row.role),
      planType: String(workspace.type ?? ''),
      planTier: String(workspace.plan_tier ?? ''),
      maxLinked: Number(workspace.max_seats ?? 1),
    }];
  });
}

/** Members and the seat limit for the workspace this phone is syncing. */
export async function loadHousehold(workspaceId: string): Promise<HouseholdSnapshot> {
  const client = requireClient();
  const workspace = await client.from('workspaces').select('name, max_seats, type, plan_tier').eq('id', workspaceId).maybeSingle();
  if (workspace.error) throw new Error(failureMessage(workspace.error));

  const roster = await client.rpc('list_household_members', { p_workspace_id: workspaceId });
  let rows = (Array.isArray(roster.data) ? roster.data : []) as MemberRow[];
  if (roster.error || rows.length === 0) {
    const named = await client
      .from('workspace_members')
      .select('user_id, role, device_name, display_name, joined_at')
      .eq('workspace_id', workspaceId)
      .order('joined_at', { ascending: true });
    rows = (named.data ?? []) as MemberRow[];
    if (named.error) {
      if (!/display_name/i.test(failureMessage(named.error))) throw new Error(failureMessage(named.error));
      const plain = await client
        .from('workspace_members')
        .select('user_id, role, device_name, joined_at')
        .eq('workspace_id', workspaceId)
        .order('joined_at', { ascending: true });
      if (plain.error) throw new Error(failureMessage(plain.error));
      rows = (plain.data ?? []) as MemberRow[];
    }
  }

  const { data: sessionData } = await client.auth.getSession();
  const sessionUser = sessionData.session?.user;

  return {
    workspaceId,
    name: String(workspace.data?.name ?? 'Household'),
    maxLinked: Number(workspace.data?.max_seats ?? 1),
    planType: String(workspace.data?.type ?? 'residential'),
    planTier: String(workspace.data?.plan_tier ?? 'solo'),
    members: rows.map((row) => ({
      userId: String(row.user_id),
      role: String(row.role),
      deviceName: String(row.device_name ?? ''),
      displayName: String(row.display_name ?? ''),
      email: String(row.email ?? (row.user_id === sessionUser?.id ? sessionUser.email ?? '' : '')),
      joinedAt: row.joined_at ? String(row.joined_at) : undefined,
    })),
  };
}

/**
 * Removes this account from a household it joined. The owner cannot leave this way. The phone then syncs
 * whichever workspace the account still belongs to.
 */
export async function leaveHousehold(
  db: SQLiteDatabase,
  user: { id: string; email?: string; name?: string },
  workspaceId: string,
): Promise<void> {
  const client = requireClient();
  const household = await loadHousehold(workspaceId);
  const me = household.members.find((member) => member.userId === user.id);
  if (!me) throw new Error('This account is not in that household.');
  if (me.role === 'owner') throw new Error('The owner stays with the household.');

  const removed = await client
    .from('workspace_members')
    .delete()
    .eq('workspace_id', workspaceId)
    .eq('user_id', user.id)
    .select('user_id');
  if (removed.error) throw new Error(failureMessage(removed.error));
  if (!removed.data?.length) throw new Error('This account could not leave the household.');

  await forgetWorkspace(db, user.id);
  const { runSync } = await import('@/services/syncService');
  await runSync(db, user);
}

/**
 * Makes this phone sync the household the invite was issued for. Redeeming already stored the membership on
 * that workspace; a sync failure here does not undo the link. The owner's plan is stored locally so Settings
 * shows it before the next full sync.
 */
export async function linkJoinedHousehold(db: SQLiteDatabase, userId: string, workspaceId: string): Promise<void> {
  await adoptWorkspace(db, userId, workspaceId);
  await syncWorkspace(db, workspaceId);
  try {
    const seats = await loadMemberPlans(userId);
    await syncInheritedSubscription(db, userId, coveringTierId(seats));
    await cacheHousehold(db, await loadHousehold(workspaceId));
  } catch (error) {
    console.warn('Could not store the linked household', error);
  }
}
