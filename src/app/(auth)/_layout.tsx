import { Stack } from 'expo-router';

/** Where nobody-is-signed-in lands. No header and no gestures: the way out is signing in or carrying on without one. */
export default function AuthLayout() {
  return (
    <Stack screenOptions={{ headerShown: false, gestureEnabled: false }}>
      <Stack.Screen name="welcome" />
    </Stack>
  );
}
