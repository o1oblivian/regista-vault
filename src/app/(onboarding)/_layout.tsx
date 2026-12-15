import { Stack } from 'expo-router';

export const unstable_settings = { anchor: 'account-type' };

/**
 * The setup sequence, after the auth screen: account type. A Residential account is finished there and opens the
 * vault. A Commercial account goes on to trade and crew, then plans, and finishing or skipping the plan opens the
 * vault. No header and no swipe-back: the only ways forward and back are the buttons on each screen. The root guard
 * stays in this group until `onboarding_completed` is true.
 */
export default function OnboardingLayout() {
  return (
    <Stack screenOptions={{ headerShown: false, gestureEnabled: false, animation: 'slide_from_right' }}>
      <Stack.Screen name="account-type" />
      <Stack.Screen name="trade" />
      <Stack.Screen name="plan" />
      <Stack.Screen name="complete" />
    </Stack>
  );
}
