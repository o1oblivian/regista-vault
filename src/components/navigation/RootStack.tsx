import { router, Stack } from 'expo-router';

import { HeaderTextButton } from '@/components/HeaderTextButton';

/** A modal leaves with Close, where a pushed screen goes back with an arrow. A screen that needs Cancel or Done sets its own. */
function CloseButton() {
  return <HeaderTextButton label="Close" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />;
}

/**
 * Modal screens share one header: a centred title with Close on the left, and no back label, so a custom Cancel on the left can never run into the title or the name of the screen underneath.
 */
const MODAL_WITH_HEADER = {
  presentation: 'modal',
  headerShown: true,
  headerTitleAlign: 'center',
  headerBackButtonDisplayMode: 'minimal',
  headerTitleStyle: { fontSize: 16 },
  headerLeft: () => <CloseButton />,
} as const;

/** Tabs at the root, with the Add screen, forms and item screens presented over them. */
export function RootStack() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="(tabs)" />
      {/* Nobody signed in: sign in, create an account, or carry on without one. */}
      <Stack.Screen name="(auth)" options={{ gestureEnabled: false, animation: 'fade' }} />
      {/* Setup for a new or unfinished account. No swipe-back: the root guard decides when it ends. */}
      <Stack.Screen name="(onboarding)" options={{ gestureEnabled: false, animation: 'fade' }} />
      <Stack.Screen name="add" options={{ ...MODAL_WITH_HEADER, title: 'Add' }} />
      <Stack.Screen name="value" options={{ ...MODAL_WITH_HEADER, title: 'Cost basis' }} />
      <Stack.Screen name="tax-summary" options={{ ...MODAL_WITH_HEADER, title: 'Tax summary' }} />
      <Stack.Screen name="find" options={{ ...MODAL_WITH_HEADER, title: 'Find an item' }} />
      <Stack.Screen name="coverage" options={{ ...MODAL_WITH_HEADER, title: 'Coverage' }} />
      <Stack.Screen name="recalls" options={{ ...MODAL_WITH_HEADER, title: 'Recall watch' }} />
      <Stack.Screen name="bin" options={{ ...MODAL_WITH_HEADER, title: 'Bin' }} />
      <Stack.Screen name="account" options={{ ...MODAL_WITH_HEADER, title: 'Account' }} />
      <Stack.Screen name="new-password" options={{ ...MODAL_WITH_HEADER, title: 'New password' }} />
      <Stack.Screen name="subscription" options={{ ...MODAL_WITH_HEADER, title: 'Plans' }} />
      <Stack.Screen name="plans-features" options={{ ...MODAL_WITH_HEADER, title: 'Plans & features' }} />
      <Stack.Screen name="invite" options={{ headerShown: false }} />
      <Stack.Screen name="join" options={{ ...MODAL_WITH_HEADER, title: 'Join' }} />
      <Stack.Screen name="add-product" options={{ ...MODAL_WITH_HEADER, title: 'Add a product' }} />
      <Stack.Screen name="find-online" options={{ ...MODAL_WITH_HEADER, title: 'Find it online' }} />
      <Stack.Screen name="asset/new" options={{ ...MODAL_WITH_HEADER, title: 'Add item' }} />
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
      <Stack.Screen name="asset/setup/[id]" options={{ ...MODAL_WITH_HEADER, title: 'Attach proof & set up', gestureEnabled: false }} />
      <Stack.Screen
        name="asset/edit/[id]"
        options={{
          ...MODAL_WITH_HEADER,
          title: 'Edit item',
          // A fade keeps the form from reflowing into a half-sized card on the way back to the item.
          presentation: 'card',
          animation: 'fade',
          animationDuration: 180,
          headerBackVisible: false,
        }}
      />
      <Stack.Screen name="maintenance/complete/[id]" options={{ ...MODAL_WITH_HEADER, title: 'Complete service' }} />
      <Stack.Screen name="reminder/[id]" options={{ ...MODAL_WITH_HEADER, title: 'Reminder times' }} />
      <Stack.Screen name="document/new" options={{ ...MODAL_WITH_HEADER, title: 'Add document' }} />
      <Stack.Screen name="verify" options={{ ...MODAL_WITH_HEADER, title: 'Verify dossier' }} />
      <Stack.Screen name="contact" options={{ ...MODAL_WITH_HEADER, title: 'Contact support' }} />
      <Stack.Screen name="privacy" options={{ ...MODAL_WITH_HEADER, title: 'Privacy policy' }} />
      <Stack.Screen name="terms" options={{ ...MODAL_WITH_HEADER, title: 'Terms of use' }} />
      <Stack.Screen name="document/[id]" options={{ presentation: 'fullScreenModal', animation: 'fade' }} />
    </Stack>
  );
}
