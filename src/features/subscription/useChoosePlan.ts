import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { Alert } from 'react-native';

import { getActiveSubscription } from '@/db/repositories/subscriptions';
import { setAccountType, setBusinessTrade, setCrewSize } from '@/db/repositories/preferences';
import { ledgerForTier } from '@/features/account/accountType';
import { preferenceTradeFor, type CrewSize } from '@/features/account/businessProfile';
import { useAuth } from '@/features/auth/AuthContext';
import { purchaseTier, purchasesAvailable, syncSubscription } from '@/services/purchases/purchasesService';
import { subscribeToTier } from '@/services/subscriptionService';
import type { SubscriptionTier, SubscriptionTierId } from '@/types/subscription';

export interface BusinessAnswers {
  /** A trade id, or the words typed for Other. A typed trade is stored on the preference as Other. */
  trade: string | null;
  crew: CrewSize | null;
}

/** How plans can be taken in this build: through the store, recorded locally while developing, or not at all. */
export function planChoiceMode() {
  const isStoreBilling = purchasesAvailable();
  // Expo Go and builds without a working store key can only record a plan locally, and only while developing.
  const canTestLocally = !isStoreBilling && __DEV__;
  /** False in a build where nothing can be bought or tested, so a plan cannot be chosen at all. */
  const canChoose = isStoreBilling || canTestLocally;
  return { isStoreBilling, canTestLocally, canChoose };
}

/**
 * Choosing a plan, shared by the Plans screen and the setup flow. A plan belongs to the signed-in account.
 * `choose` resolves true only when that plan is now the account's active plan, so a caller that moves on
 * afterwards (setup does) can trust it.
 */
export function useChoosePlan() {
  const db = useSQLiteContext();
  const { status, user } = useAuth();
  const ownerId = status === 'signedIn' && user ? user.id : '';
  const [busyTier, setBusyTier] = useState<SubscriptionTierId | null>(null);

  const { isStoreBilling, canTestLocally, canChoose } = planChoiceMode();

  const choose = async (tier: SubscriptionTier, business?: BusinessAnswers): Promise<boolean> => {
    if (busyTier) return false;
    if (ownerId === '') {
      Alert.alert('Sign in to choose a plan', 'A plan belongs to the account that chooses it. Sign in, then pick a plan.');
      return false;
    }
    if (!canChoose) {
      Alert.alert('Plans are not available yet', 'Purchases are not switched on in this build. Nothing was charged.');
      return false;
    }
    if (tier.group === 'industrial' && (!business?.trade || !business.crew)) {
      Alert.alert(
        'Tell us about the business',
        'Choose the trade, and whether it is just you or a bigger crew. Then pick the plan.'
      );
      return false;
    }

    setBusyTier(tier.id);
    try {
      if (tier.group === 'industrial' && business?.trade && business.crew) {
        await setBusinessTrade(db, preferenceTradeFor(business.trade));
        await setCrewSize(db, business.crew);
      }
      if (isStoreBilling) {
        const result = await purchaseTier(tier.id);
        if (!result.ok) {
          if (!result.cancelled) Alert.alert('Could not complete the purchase', result.message);
          return false;
        }
        // Commit the customer info from the purchase callback. Do not wait for a second store read.
        await syncSubscription(db, ownerId, result.customerInfo);
      } else {
        await subscribeToTier(db, tier.id, ownerId);
        await setAccountType(db, ledgerForTier(tier.id));
      }
      const active = await getActiveSubscription(db, ownerId);
      if (!active) {
        Alert.alert('Plan not active yet', 'The store has not confirmed the plan yet. Try Restore purchases in a moment.');
        return false;
      }
      return true;
    } catch (error) {
      Alert.alert('Could not change plan', error instanceof Error ? error.message : String(error));
      return false;
    } finally {
      setBusyTier(null);
    }
  };

  return { ownerId, isStoreBilling, canTestLocally, canChoose, busyTier, choose };
}
