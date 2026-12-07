import { router, useRootNavigationState, useSegments } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';

import { useTheme } from '@/core/theme';

import { gateRedirect } from './onboardingGate';
import { useOnboardingGate } from './useOnboardingGate';

/**
 * The root navigation guard. Renders nothing visible except a plain cover while it decides.
 *
 *  - Nobody signed in, and no "continue without an account": /welcome.
 *  - Signed in, `onboarding_completed` false: /intro, the first of the setup screens, from wherever the person lands
 *    (a new sign-up, a sign-in, or an app opened with a saved session). The setup screens have no back gesture and no
 *    way out into the tabs, and this runs again on every route change, so the tabs cannot be reached half-finished.
 *  - Signed in with setup finished (or carrying on without an account): the welcome and setup screens send the person
 *    on to /(tabs).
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

  const covering = gate === 'checking' || redirect === '/welcome' || redirect === '/intro';
  if (!covering) return null;
  return <View pointerEvents="auto" style={[StyleSheet.absoluteFill, { backgroundColor: colors.background }]} />;
}
