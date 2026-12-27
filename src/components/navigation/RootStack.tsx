import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useModalHeaderOptions } from './modalHeader';

/** Tabs at the root, with the Add screen, forms and item screens presented over them. */
export function RootStack() {
  const { t } = useTranslation();
  const modal = useModalHeaderOptions();
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="(tabs)" />
      {/* Nobody signed in: sign in, create an account, or carry on without one. */}
      <Stack.Screen name="(auth)" options={{ gestureEnabled: false, animation: 'fade' }} />
      {/* Setup for a new or unfinished account. No swipe-back: the root guard decides when it ends. */}
      <Stack.Screen name="(onboarding)" options={{ gestureEnabled: false, animation: 'fade' }} />
      <Stack.Screen name="add" options={{ ...modal, title: t('routes.add') }} />
      <Stack.Screen name="value" options={{ ...modal, title: t('routes.costBasis') }} />
      <Stack.Screen name="tax-summary" options={{ ...modal, title: t('settings.exportTitle') }} />
      <Stack.Screen name="find" options={{ ...modal, title: t('routes.findItem') }} />
      <Stack.Screen name="coverage" options={{ ...modal, title: t('maintenance.coverage') }} />
      <Stack.Screen name="recalls" options={{ ...modal, title: t('maintenance.recalls') }} />
      <Stack.Screen name="bin" options={{ ...modal, title: t('settings.bin') }} />
      <Stack.Screen name="account" options={{ ...modal, title: t('routes.account') }} />
      <Stack.Screen name="new-password" options={{ ...modal, title: t('routes.newPassword') }} />
      <Stack.Screen name="subscription" options={{ ...modal, title: t('routes.plans') }} />
      <Stack.Screen name="plans-features" options={{ ...modal, title: t('settings.plansFeatures') }} />
      <Stack.Screen name="invite" options={{ headerShown: false }} />
      <Stack.Screen name="join" options={{ ...modal, title: t('routes.join') }} />
      <Stack.Screen name="add-product" options={{ ...modal, title: t('routes.addProduct') }} />
      <Stack.Screen name="find-online" options={{ ...modal, title: t('routes.findOnline') }} />
      <Stack.Screen name="asset/new" options={{ ...modal, title: t('common.addItem') }} />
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
      <Stack.Screen name="asset/setup/[id]" options={{ ...modal, title: t('routes.attachProof'), gestureEnabled: false }} />
      <Stack.Screen
        name="asset/edit/[id]"
        options={{
          ...modal,
          title: t('routes.editItem'),
          // A fade keeps the form from reflowing into a half-sized card on the way back to the item.
          presentation: 'card',
          animation: 'fade',
          animationDuration: 180,
          headerBackVisible: false,
        }}
      />
      <Stack.Screen name="maintenance/complete/[id]" options={{ ...modal, title: t('routes.completeService') }} />
      <Stack.Screen name="reminder/[id]" options={{ ...modal, title: t('routes.reminderTimes') }} />
      <Stack.Screen name="document/new" options={{ ...modal, title: t('routes.addDocument') }} />
      <Stack.Screen name="receipt/import" options={{ ...modal, title: t('add.receiptTitle') }} />
      <Stack.Screen name="verify" options={{ ...modal, title: t('routes.verifyDossier') }} />
      <Stack.Screen name="contact" options={{ ...modal, title: t('settings.contactSupport') }} />
      <Stack.Screen name="privacy" options={{ ...modal, title: t('settings.privacyPolicy') }} />
      <Stack.Screen name="terms" options={{ ...modal, title: t('settings.termsOfUse') }} />
      <Stack.Screen name="analytics-check" options={{ ...modal, title: t('settings.devTools') }} />
      <Stack.Screen name="document/[id]" options={{ presentation: 'fullScreenModal', animation: 'fade' }} />
    </Stack>
  );
}
