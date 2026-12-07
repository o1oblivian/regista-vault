import type { SQLiteDatabase } from 'expo-sqlite';

import { redemptionIsInactive, type InviteRole } from '@/features/household/inviteMessage';
import { getSupabase } from '@/services/supabase/client';
import { syncWorkspace } from '@/services/syncEngine';
import { adoptWorkspace } from '@/services/workspaceService';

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
}

export interface HouseholdSnapshot {
  workspaceId: string;
  name: string;
  maxLinked: number;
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

/**
 * Saves `code` against the owner's household. An open code for the same role is reused, so sharing again does
 * not discard a code someone already has. Tries a fresh code when the first one collides.
 */
export async function publishInvite(role: InviteRole, nextCode: () => string): Promise<StoredInvite> {
  const client = requireClient();
  let last: unknown;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const code = nextCode();
    const { data, error } = await client.rpc('create_household_invite', { p_code: code, p_role: role });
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
}

/** Members and the seat limit for the workspace this phone is syncing. */
export async function loadHousehold(workspaceId: string): Promise<HouseholdSnapshot> {
  const client = requireClient();
  const workspace = await client.from('workspaces').select('name, max_seats').eq('id', workspaceId).maybeSingle();
  if (workspace.error) throw new Error(failureMessage(workspace.error));

  const named = await client
    .from('workspace_members')
    .select('user_id, role, device_name, display_name, joined_at')
    .eq('workspace_id', workspaceId)
    .order('joined_at', { ascending: true });
  let rows = (named.data ?? []) as MemberRow[];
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

  return {
    workspaceId,
    name: String(workspace.data?.name ?? 'Household'),
    maxLinked: Number(workspace.data?.max_seats ?? 1),
    members: rows.map((row) => ({
      userId: String(row.user_id),
      role: String(row.role),
      deviceName: String(row.device_name ?? ''),
      displayName: String(row.display_name ?? ''),
    })),
  };
}

/**
 * Makes this phone sync the household the account just joined. Membership is already stored; a sync failure
 * here does not undo the link.
 */
export async function linkJoinedHousehold(db: SQLiteDatabase, userId: string, workspaceId: string): Promise<void> {
  await adoptWorkspace(db, userId, workspaceId);
  await syncWorkspace(db, workspaceId);
}
