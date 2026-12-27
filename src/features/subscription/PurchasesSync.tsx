import { useSQLiteContext } from 'expo-sqlite';
import { useEffect } from 'react';

import { claimUnownedPlan } from '@/db/repositories/subscriptions';
import { tierFromActiveEntitlements } from '@/services/purchases/entitlements';
import type { SubscriptionTierId } from '@/types/subscription';
import { useAuth } from '@/features/auth/AuthContext';
import {
  configurePurchases,
  identifyPurchaser,
  onCustomerInfoChange,
  refreshCustomerInfo,
  syncSubscription,
} from '@/services/purchases/purchasesService';
import {
  clearRevenueCatShadow,
  publishRevenueCatTier,
} from '@/services/purchases/revenueCatShadow';

const warn = (error: unknown) => console.warn('Could not sync the plan', error);

/**
 * Renders nothing. Configures RevenueCat once at startup and keeps the buyer identity in step with Supabase auth:
 * logIn on sign-in, logOut/clear shadow on sign-out, without touching the persisted Supabase session. RevenueCat's
 * customer info shadows into an in-memory store before the local plan write, so restored/paid plans apply first turn.
 */
export function PurchasesSync() {
  const db = useSQLiteContext();
  const { status, user } = useAuth();
  const userId = user?.id ?? null;

  useEffect(() => {
    configurePurchases();
  }, []);

  useEffect(() => {
    if (status === 'loading') return;
    const available = configurePurchases();
    if (!available) {
      clearRevenueCatShadow();
      return;
    }
    if (!userId) {
      clearRevenueCatShadow();
      void identifyPurchaser(null).catch(warn);
      return;
    }

    let cancelled = false;
    let stop = () => undefined as void;
    const publish = (tierId: SubscriptionTierId | null) => {
      if (!cancelled) publishRevenueCatTier(userId, tierId);
    };

    void (async () => {
      try {
        await claimUnownedPlan(db);
        if (cancelled) return;
        await identifyPurchaser(userId);
        if (cancelled) return;
        stop = onCustomerInfoChange((info) => {
          if (cancelled) return;
          publish(tierFromActiveEntitlements(info.entitlements.active));
          void syncSubscription(db, userId, info).catch(warn);
        });
        const info = await refreshCustomerInfo();
        if (cancelled) return;
        publish(info ? tierFromActiveEntitlements(info.entitlements.active) : null);
        await syncSubscription(db, userId, info ?? undefined);
      } catch (error) {
        publish(null);
        warn(error);
      }
    })();

    return () => {
      cancelled = true;
      stop();
    };
  }, [db, status, userId]);

  return null;
}
