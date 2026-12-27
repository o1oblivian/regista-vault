import type { SQLiteDatabase } from 'expo-sqlite';
import { useCallback, useSyncExternalStore } from 'react';

import { getActiveSubscription } from '@/db/repositories/subscriptions';
import { useLiveQuery } from '@/db/useLiveQuery';
import { ledgerForTier, type AccountType } from '@/domain/account/accountType';
import { revenueCatOnlyQuotaGateEnabled } from '@/config/featureFlags';
import { useAuth } from '@/features/auth/AuthContext';
import { resolveBridgedEntitlement } from '@/services/purchases/entitlementBridge';
import { purchasesAvailable } from '@/services/purchases/purchasesService';
import { useRevenueCatShadow } from '@/services/purchases/revenueCatShadow';
import type { SubscriptionTierId } from '@/types/subscription';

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
 * The paid tier that unlocks the ledger and removes the free-item limit, plus whether that entitlement is still
 * loading. Reads the RevenueCat shadow first and unions it with local/manual/legacy subscriptions and the
 * Supabase/inherited household grant unless the RevenueCat-only rollback flag is enabled.
 */
export function useEntitlement(): {
  tierId: SubscriptionTierId | null | undefined;
  hasPlan: boolean;
  loading: boolean;
} {
  const { status, user } = useAuth();
  const { data, isLoading } = useActiveSubscription();
  const householdTierId = useHouseholdTier();
  const shadow = useRevenueCatShadow();
  const userId = status === 'signedIn' && user ? user.id : null;
  const legacyTierId = entitlementForAccount({
    localTierId: isLoading ? undefined : (data?.tierId ?? null),
    householdTierId,
  });
  const revenueCatTierId = userId ? (shadow?.userId === userId ? shadow.tierId : undefined) : null;
  const tierId = userId
    ? resolveBridgedEntitlement({
        legacyTierId,
        revenueCatTierId,
        revenueCatAvailable: purchasesAvailable(),
        revenueCatOnly: revenueCatOnlyQuotaGateEnabled(),
      })
    : legacyTierId;
  return { tierId, hasPlan: tierId !== undefined && tierId !== null, loading: tierId === undefined };
}

/** The tier that unlocks the ledger and removes the free-item limit. Undefined while that lookup is pending. */
export function useEffectiveTierId(): SubscriptionTierId | null | undefined {
  return useEntitlement().tierId;
}

/** The ledger the active plan allows. No plan, and every Residential plan, is the household list. */
export function useLedger(): AccountType {
  return ledgerForTier(useEffectiveTierId() ?? undefined);
}
