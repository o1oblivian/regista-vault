import type { SQLiteDatabase } from 'expo-sqlite';

import { dbAll, dbFirst, dbRun, dbTransaction } from '@/db/query';

export interface CachedMember {
  userId: string;
  role: string;
  deviceName: string;
  displayName: string;
  email: string;
  joinedAt?: string;
}

export interface CachedHousehold {
  workspaceId: string;
  name: string;
  maxLinked: number;
  planType: string;
  planTier: string;
  members: CachedMember[];
}

function joinedMs(value: string | undefined): number {
  const parsed = value ? Date.parse(value) : Number.NaN;
  return Number.isFinite(parsed) ? parsed : Date.now();
}

/**
 * Stores the household roster on this phone. Items, receipts and work logs arrive through workspace sync;
 * this is the member list those records belong to, so the seat count is here even before Settings is opened.
 */
export async function cacheHousehold(db: SQLiteDatabase, snapshot: CachedHousehold): Promise<void> {
  if (snapshot.planType !== 'residential' && snapshot.planType !== 'industrial') return;
  if (snapshot.planTier !== 'solo' && snapshot.planTier !== 'duo' && snapshot.planTier !== 'fleet') return;
  const now = Date.now();
  const owner = snapshot.members.find((member) => member.role === 'owner');
  await dbTransaction(db, async () => {
    await dbRun(
      db,
      `INSERT INTO workspaces (id, name, type, plan_tier, max_seats, owner_user_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         name = excluded.name,
         type = excluded.type,
         plan_tier = excluded.plan_tier,
         max_seats = excluded.max_seats,
         owner_user_id = excluded.owner_user_id,
         updated_at = excluded.updated_at`,
      [
        snapshot.workspaceId,
        snapshot.name || 'Household',
        snapshot.planType,
        snapshot.planTier,
        Math.max(1, snapshot.maxLinked),
        owner?.userId ?? null,
        now,
        now,
      ],
    );
    await dbRun(db, 'DELETE FROM workspace_members WHERE workspace_id = ?', [snapshot.workspaceId]);
    for (const member of snapshot.members) {
      if (member.role !== 'owner' && member.role !== 'partner' && member.role !== 'technician') continue;
      await dbRun(
        db,
        `INSERT INTO workspace_members (id, workspace_id, user_id, role, device_name, joined_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          `${snapshot.workspaceId}:${member.userId}`,
          snapshot.workspaceId,
          member.userId,
          member.role,
          member.deviceName || member.displayName || '',
          joinedMs(member.joinedAt),
        ],
      );
    }
  });
}

/** The roster last stored for `workspaceId`, or null when this phone has not synced it. */
export async function readCachedHousehold(db: SQLiteDatabase, workspaceId: string): Promise<CachedHousehold | null> {
  const workspace = await dbFirst<{
    name: string;
    type: string;
    plan_tier: string;
    max_seats: number;
  }>(db, 'SELECT name, type, plan_tier, max_seats FROM workspaces WHERE id = ?', [workspaceId]);
  if (!workspace) return null;
  const members = await dbAll<{ user_id: string; role: string; device_name: string; joined_at: number }>(
    db,
    'SELECT user_id, role, device_name, joined_at FROM workspace_members WHERE workspace_id = ? ORDER BY joined_at ASC',
    [workspaceId],
  );
  return {
    workspaceId,
    name: workspace.name,
    maxLinked: workspace.max_seats,
    planType: workspace.type,
    planTier: workspace.plan_tier,
    members: members.map((member) => ({
      userId: member.user_id,
      role: member.role,
      deviceName: member.device_name,
      displayName: '',
      email: '',
      joinedAt: new Date(member.joined_at).toISOString(),
    })),
  };
}
