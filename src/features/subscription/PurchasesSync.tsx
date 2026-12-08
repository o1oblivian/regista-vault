import { useSQLiteContext } from 'expo-sqlite';
import { useEffect } from 'react';

import { claimUnownedPlan } from '@/db/repositories/subscriptions';
import { useAuth } from '@/features/auth/AuthContext';
import {
  configurePurchases,
  identifyPurchaser,
  onCustomerInfoChange,
  syncSubscription,
} from '@/services/purchases/purchasesService';

const warn = (error: unknown) => console.warn('Could not sync the plan', error);

/**
 * Renders nothing. Keeps the plan shown in the app in step with the store: on launch, when the signed-in
 * account changes, and whenever RevenueCat reports a customer info update (a purchase that finishes after the
 * sheet closes, a renewal, or a refund). Each update is written locally and published to the screens. When
 * purchases are not set up (no key, or Expo Go) every call is a no-op.
 */
export function PurchasesSync() {
  const db = useSQLiteContext();
  const { status, user } = useAuth();
  const userId = user?.id ?? null;

  useEffect(() => {
    if (!configurePurchases() || !userId) return;
    return onCustomerInfoChange((info) => void syncSubscription(db, userId, info).catch(warn));
  }, [db, userId]);

  useEffect(() => {
    if (status === 'loading') return;
    void claimUnownedPlan(db)
      .then(() => (userId ? identifyPurchaser(userId).then(() => syncSubscription(db, userId)) : undefined))
      .catch(warn);
  }, [db, status, userId]);

  return null;
}
