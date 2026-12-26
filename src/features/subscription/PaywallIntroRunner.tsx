import { useSegments } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';

import { usePaywallIntroSeen } from '@/db/hooks';
import { setPaywallIntroSeen } from '@/db/repositories/preferences';
import { useOnboardingGate } from '@/features/onboarding/useOnboardingGate';
import { hostedPaywallAvailable } from '@/services/purchases/paywallService';

import { RevenueCatPaywallModal } from './components/RevenueCatPaywallModal';
import { shouldOfferOnboardingPaywall } from './paywallIntro';
import { useEffectiveTierId } from './usePlan';

/**
 * Shows RevenueCat's hosted paywall once after setup finishes to someone with no plan. Closing it records that it
 * was shown, so it never opens again, and the person carries on with the 15 free items. If RevenueCat cannot present
 * the paywall yet, it closes without recording the visit so the trigger can still run once Flows are published.
 */
export function PaywallIntroRunner() {
  const db = useSQLiteContext();
  const { gate } = useOnboardingGate();
  const effectiveTierId = useEffectiveTierId();
  const { data: seen } = usePaywallIntroSeen();
  const segments = useSegments();
  const route = (segments as readonly string[])[0];
  const [open, setOpen] = useState(false);

  const shouldShow = shouldOfferOnboardingPaywall({
    gate,
    effectiveTierId,
    alreadySeen: seen,
    paywallAvailable: hostedPaywallAvailable(),
    route,
  });

  useEffect(() => {
    if (!shouldShow || open) return;
    const timer = setTimeout(() => setOpen(true), 600);
    return () => clearTimeout(timer);
  }, [shouldShow, open]);

  const dismiss = useCallback(() => {
    setOpen(false);
    void setPaywallIntroSeen(db);
  }, [db]);
  const closeWithoutSeen = useCallback(() => setOpen(false), []);

  return <RevenueCatPaywallModal visible={open} onDismiss={dismiss} onUnavailable={closeWithoutSeen} />;
}
