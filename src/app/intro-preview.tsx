import { Redirect, router } from 'expo-router';

import { IntroScreen } from '@/features/onboarding/IntroScreen';

/**
 * Development only: opens the first-launch tour on a phone that has already finished setup, so its artwork can be
 * seen without clearing the app's data. Open it in Expo Go at `exp://<this computer>:8081/--/intro-preview`. In any
 * other build it sends the person straight to the app.
 */
export default function IntroPreviewRoute() {
  if (!__DEV__) return <Redirect href="/(tabs)" />;
  return <IntroScreen onDone={() => router.replace('/(tabs)')} />;
}
