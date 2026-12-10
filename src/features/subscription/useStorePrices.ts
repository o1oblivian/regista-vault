import { useCallback, useEffect, useState } from 'react';

import { fetchStorePrices, purchasesAvailable } from '@/services/purchases/purchasesService';
import type { StorePrice, StorePrices } from '@/services/purchases/storePricing';
import type { SubscriptionTierId } from '@/types/subscription';

const NONE: StorePrices = {};

type Status = 'off' | 'loading' | 'ready' | 'failed';

export interface PlanPricing {
  /** Props to spread on a plan card: the store price, or the state to show instead of a possibly wrong figure. */
  forTier: (tierId: SubscriptionTierId) => { storePrice?: StorePrice; priceState?: 'loading' | 'unavailable' };
  prices: StorePrices;
  status: Status;
}

/**
 * The store's current price for each plan. With store billing, a card shows a placeholder while RevenueCat answers
 * (never a built-in figure that could differ from the charge), then the store's own price string. If the store
 * answers without a plan, that card is marked unavailable. If the lookup fails outright, cards fall back to the
 * labelled built-in figure and the buy button still tries the store, so a flaky network never locks the screen.
 */
export function useStorePrices(): PlanPricing {
  const [prices, setPrices] = useState<StorePrices>(NONE);
  const [status, setStatus] = useState<Status>(() => (purchasesAvailable() ? 'loading' : 'off'));

  useEffect(() => {
    let cancelled = false;
    // Without store billing the initial 'off' status stands and nothing is fetched.
    if (!purchasesAvailable()) return;
    void fetchStorePrices().then((result) => {
      if (cancelled) return;
      if (result) setPrices(result);
      setStatus(result ? 'ready' : 'failed');
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const forTier = useCallback(
    (tierId: SubscriptionTierId) => {
      const storePrice = prices[tierId];
      if (storePrice) return { storePrice };
      if (status === 'loading') return { priceState: 'loading' as const };
      if (status === 'ready') return { priceState: 'unavailable' as const };
      return {};
    },
    [prices, status]
  );

  return { forTier, prices, status };
}
