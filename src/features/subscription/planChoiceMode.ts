import { ACCOUNTS_AVAILABLE } from '@/services/auth/authService';
import { purchasesAvailable } from '@/services/purchases/purchasesService';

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
 * Whether the free-items limit applies in this build. It needs a plan to be choosable and an account to hold it;
 * without either, asking for a plan would only lock people out of their own collection.
 */
export function itemLimitApplies(): boolean {
  return planChoiceMode().canChoose && ACCOUNTS_AVAILABLE;
}
