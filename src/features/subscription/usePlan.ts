import type { SQLiteDatabase } from 'expo-sqlite';
import { useCallback, useSyncExternalStore } from 'react';

import { getActiveSubscription } from '@/db/repositories/subscriptions';
import { useLiveQuery } from '@/db/useLiveQuery';
import { ledgerForTier, type AccountType } from '@/domain/account/accountType';
import { useAuth } from '@/features/auth/AuthContext';

import { entitlementForAccount } from './householdEntitlement';
import { useHouseholdTier } from './householdEntitlementStore';
import { getPublishedPlan, subscribePublishedPlan } from './planRefresh';

/**
 * The plan the signed-in account chose. Another account's plan, and a signed-out phone, return nothing.
 * A purchase publishes the new plan in the same turn it is saved, so this updates without waiting for the
 * database listener or an app restart. The listener still refreshes a plan that changes in the background.
 */
export function useActiveSubscription() {
  const { status, user } = useAuth();
  const ownerId = status === 'signedIn' && user ? user.id : '';
  const published = useSyncExternalStore(subscribePublishedPlan, getPublishedPlan, getPublishedPlan);
  const query = useCallback((db: SQLiteDatabase) => getActiveSubscription(db, ownerId), [ownerId]);
  const live = useLiveQuery(query, ['subscriptions']);
  if (ownerId !== '' && published?.ownerId === ownerId) {
    return { data: published.plan, error: live.error, isLoading: false };
  }
  return live;
}

/**
 * The tier that unlocks the ledger and removes the free-item limit. A partner or technician inherits the
 * owner's paid household plan. Undefined while that lookup is still in flight.
 */
export function useEffectiveTierId() {
  const { data, isLoading } = useActiveSubscription();
  const householdTierId = useHouseholdTier();
  return entitlementForAccount({
    localTierId: isLoading ? undefined : (data?.tierId ?? null),
    householdTierId,
  });
}

/** The ledger the active plan allows. No plan, and every Residential plan, is the household list. */
export function useLedger(): AccountType {
  return ledgerForTier(useEffectiveTierId() ?? undefined);
}
