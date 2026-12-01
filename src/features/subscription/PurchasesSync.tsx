import { useSQLiteContext } from 'expo-sqlite';
import { useEffect } from 'react';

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
 * account changes, and whenever the store reports a change such as a renewal or a refund. When purchases are
 * not set up (no key, or Expo Go) every call is a no-op.
 */
export function PurchasesSync() {
  const db = useSQLiteContext();
  const { status, user } = useAuth();
  const userId = user?.id ?? null;

  useEffect(() => {
    if (!configurePurchases()) return;
    return onCustomerInfoChange((info) => void syncSubscription(db, info).catch(warn));
  }, [db]);

  useEffect(() => {
    if (status === 'loading') return;
    void identifyPurchaser(userId)
      .then(() => syncSubscription(db))
      .catch(warn);
  }, [db, status, userId]);

  return null;
}
