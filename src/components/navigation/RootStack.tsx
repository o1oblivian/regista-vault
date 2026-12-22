import { Stack } from 'expo-router';

import { useModalHeaderOptions } from './modalHeader';

/** Tabs at the root, with the Add screen, forms and item screens presented over them. */
export function RootStack() {
  const modal = useModalHeaderOptions();
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="(tabs)" />
      {/* Nobody signed in: sign in, create an account, or carry on without one. */}
      <Stack.Screen name="(auth)" options={{ gestureEnabled: false, animation: 'fade' }} />
      {/* Setup for a new or unfinished account. No swipe-back: the root guard decides when it ends. */}
      <Stack.Screen name="(onboarding)" options={{ gestureEnabled: false, animation: 'fade' }} />
      <Stack.Screen name="add" options={{ ...modal, title: 'Add' }} />
      <Stack.Screen name="value" options={{ ...modal, title: 'Cost basis' }} />
      <Stack.Screen name="tax-summary" options={{ ...modal, title: 'Export & Tax Summary' }} />
      <Stack.Screen name="find" options={{ ...modal, title: 'Find an item' }} />
      <Stack.Screen name="coverage" options={{ ...modal, title: 'Coverage' }} />
      <Stack.Screen name="recalls" options={{ ...modal, title: 'Recall watch' }} />
      <Stack.Screen name="bin" options={{ ...modal, title: 'Bin' }} />
      <Stack.Screen name="account" options={{ ...modal, title: 'Account' }} />
      <Stack.Screen name="new-password" options={{ ...modal, title: 'New password' }} />
      <Stack.Screen name="subscription" options={{ ...modal, title: 'Plans' }} />
      <Stack.Screen name="plans-features" options={{ ...modal, title: 'Plans & features' }} />
      <Stack.Screen name="invite" options={{ headerShown: false }} />
      <Stack.Screen name="join" options={{ ...modal, title: 'Join' }} />
      <Stack.Screen name="add-product" options={{ ...modal, title: 'Add a product' }} />
      <Stack.Screen name="find-online" options={{ ...modal, title: 'Find it online' }} />
      <Stack.Screen name="asset/new" options={{ ...modal, title: 'Add item' }} />
      <Stack.Screen
        name="asset/[id]"
        options={{
          headerShown: true,
          title: '',
          headerBackButtonDisplayMode: 'minimal',
          headerShadowVisible: false,
          headerTitleAlign: 'center',
          headerTitleStyle: { fontSize: 15 },
        }}
      />
      <Stack.Screen name="asset/setup/[id]" options={{ ...modal, title: 'Attach proof & set up', gestureEnabled: false }} />
      <Stack.Screen
        name="asset/edit/[id]"
        options={{
          ...modal,
          title: 'Edit item',
          // A fade keeps the form from reflowing into a half-sized card on the way back to the item.
          presentation: 'card',
          animation: 'fade',
          animationDuration: 180,
          headerBackVisible: false,
        }}
      />
      <Stack.Screen name="maintenance/complete/[id]" options={{ ...modal, title: 'Complete service' }} />
      <Stack.Screen name="reminder/[id]" options={{ ...modal, title: 'Reminder times' }} />
      <Stack.Screen name="document/new" options={{ ...modal, title: 'Add document' }} />
      <Stack.Screen name="receipt/import" options={{ ...modal, title: 'Add from a receipt' }} />
      <Stack.Screen name="verify" options={{ ...modal, title: 'Verify dossier' }} />
      <Stack.Screen name="contact" options={{ ...modal, title: 'Contact support' }} />
      <Stack.Screen name="privacy" options={{ ...modal, title: 'Privacy policy' }} />
      <Stack.Screen name="terms" options={{ ...modal, title: 'Terms of use' }} />
      <Stack.Screen name="analytics-check" options={{ ...modal, title: 'Open timestamps' }} />
      <Stack.Screen name="document/[id]" options={{ presentation: 'fullScreenModal', animation: 'fade' }} />
    </Stack>
  );
}
