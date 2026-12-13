import type { SQLiteDatabase } from 'expo-sqlite';

import { activateSubscription, deactivateSubscriptions, getActiveSubscription } from '@/db/repositories/subscriptions';
import { findTier } from '@/domain/subscription/tiers';
import { publishPlan } from '@/features/subscription/planRefresh';
import { addMonthsIso, todayIso } from '@/lib/dates';
import type { SubscriptionTierId } from '@/types/subscription';

/**
 * Records `tierId` as the active plan, starting today and renewing in a month, and retires any
 * previous plan. This is local entitlement state only: no payment is taken.
 */
export async function subscribeToTier(db: SQLiteDatabase, tierId: SubscriptionTierId, ownerId: string): Promise<void> {
  const tier = findTier(tierId);
  const startedAt = todayIso();
  await activateSubscription(db, {
    ownerId,
    tierId: tier.id,
    name: tier.name,
    priceAud: tier.priceAud,
    maxScreens: tier.maxScreens,
    startedAt,
    renewsAt: addMonthsIso(startedAt, 1),
  });
  publishPlan(ownerId, await getActiveSubscription(db, ownerId));
}

export async function cancelActivePlan(db: SQLiteDatabase, ownerId: string): Promise<void> {
  await deactivateSubscriptions(db, ownerId);
  publishPlan(ownerId, null);
}
