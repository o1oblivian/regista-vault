import { router, useRootNavigationState, useSegments } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';

import { useTheme } from '@/core/theme';

import { gateRedirect } from './onboardingGate';
import { useOnboardingGate } from './useOnboardingGate';

/**
 * The root navigation guard. Renders nothing visible except a plain cover while it decides.
 *
 *  - Nobody signed in, and setup is not finished on this phone: /welcome, the auth screen (the first time, its
 *    three-slide tour comes first).
 *  - They signed in, or chose "Continue without an account", and setup is not finished: /account-type, then trade
 *    and plans for a Commercial account. The setup screens have no back gesture, and this runs again on every route
 *    change, so the tabs cannot be reached half-finished.
 *  - Setup finished (the account, or a previous visit without an account): the welcome and setup screens send the
 *    person on to /(tabs).
 *
 * While the profile is being read, and while a redirect is on its way, the cover hides the screens underneath so the
 * home dashboard never shows first.
 */
export function OnboardingGuard() {
  const colors = useTheme();
  const { gate } = useOnboardingGate();
  const segments = useSegments();
  const navigationReady = Boolean(useRootNavigationState()?.key);

  const first = (segments as readonly string[])[0];
  const redirect = gateRedirect(gate, first);

  useEffect(() => {
    if (navigationReady && redirect) router.replace(redirect);
  }, [navigationReady, redirect]);

  const covering = gate === 'checking' || redirect === '/welcome' || redirect === '/account-type';
  if (!covering) return null;
  return <View pointerEvents="auto" style={[StyleSheet.absoluteFill, { backgroundColor: colors.background }]} />;
}
