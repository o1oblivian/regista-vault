import { Stack } from 'expo-router';

export const unstable_settings = { initialRouteName: 'intro' };

/**
 * The setup sequence, in order: intro, account type, (Commercial only) trade and crew, plans, finish.
 * No header and no swipe-back: the only ways forward and back are the buttons on each screen. The root guard keeps a
 * signed-in account in this group until `onboarding_completed` is true, so the tabs cannot be reached half-finished.
 */
export default function OnboardingLayout() {
  return (
    <Stack screenOptions={{ headerShown: false, gestureEnabled: false, animation: 'slide_from_right' }}>
      <Stack.Screen name="intro" />
      <Stack.Screen name="account-type" />
      <Stack.Screen name="trade" />
      <Stack.Screen name="plan" />
      <Stack.Screen name="complete" />
    </Stack>
  );
}
