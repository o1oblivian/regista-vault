import type { SQLiteDatabase } from 'expo-sqlite';

import { dbFirst, dbRun } from '@/db/query';
import { deactivateSubscriptions, getActiveSubscription } from '@/db/repositories/subscriptions';
import { inheritedPlanRow, type HouseholdSeat } from '@/features/settings/planSummary';
import { publishPlan } from '@/features/subscription/planRefresh';
import { subscribeToTier } from '@/services/subscriptionService';
import type { SubscriptionTierId } from '@/types/subscription';

const inheritedKey = (userId: string) => `sync.inherited_plan.${userId}`;

/** The seat shape Settings uses for a plan this account inherits rather than buys. */
export function inheritedSeat(tierId: SubscriptionTierId): HouseholdSeat | null {
  switch (tierId) {
    case 'RESIDENTIAL_DUO':
      return { role: 'partner', planType: 'residential', planTier: 'duo', maxLinked: 2 };
    case 'INDUSTRIAL_SOLO':
      return { role: 'partner', planType: 'industrial', planTier: 'solo', maxLinked: 1 };
    case 'INDUSTRIAL_FLEET':
      return { role: 'technician', planType: 'industrial', planTier: 'fleet', maxLinked: 999 };
    default:
      return null;
  }
}

/** The Settings line for a tier inherited from the owner, or null when this account bought it. */
export function inheritedPlanLabel(tierId: SubscriptionTierId | null): { title: string; subtitle: string } | null {
  if (!tierId) return null;
  const seat = inheritedSeat(tierId);
  return seat ? inheritedPlanRow(seat) : null;
}

/** The tier last written because this account inherits it, or null when the local plan is their own. */
export async function readInheritedTier(db: SQLiteDatabase, userId: string): Promise<SubscriptionTierId | null> {
  const value = (await dbFirst<{ value: string }>(db, 'SELECT value FROM app_meta WHERE key = ?', [inheritedKey(userId)]))?.value ?? null;
  if (value === 'RESIDENTIAL_DUO' || value === 'INDUSTRIAL_SOLO' || value === 'INDUSTRIAL_FLEET') return value;
  return null;
}

/**
 * Stores the owner's plan on this phone so Settings does not fall back to "Choose a plan".
 * Passing null clears that copy only when the row was itself inherited, and leaves a plan this phone bought.
 * The same tier on a later sync does not insert another row.
 */
export async function syncInheritedSubscription(
  db: SQLiteDatabase,
  userId: string,
  tierId: SubscriptionTierId | null,
): Promise<void> {
  const key = inheritedKey(userId);
  const marked = await readInheritedTier(db, userId);
  if (!tierId) {
    if (!marked) return;
    await deactivateSubscriptions(db, userId);
    await dbRun(db, 'DELETE FROM app_meta WHERE key = ?', [key]);
    publishPlan(userId, null);
    return;
  }
  const current = await getActiveSubscription(db, userId);
  if (marked === tierId && current?.tierId === tierId) {
    publishPlan(userId, current);
    return;
  }
  // A plan this phone bought stays. Replacing it would mark it inherited, and leaving the household would delete it.
  if (current && !marked) {
    publishPlan(userId, current);
    return;
  }
  await subscribeToTier(db, tierId, userId);
  await dbRun(db, 'INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)', [key, tierId]);
}
