import type { ErrorBoundaryProps } from 'expo-router';
import { SQLiteProvider } from 'expo-sqlite';
import { Suspense } from 'react';
import { Platform } from 'react-native';

import { RootStack } from '@/components/navigation/RootStack';
import '@/core/webAlert';
import { NavigationThemeProvider, ThemedStatusBar, ThemeProvider, useBrandFonts } from '@/core/theme';
import { SplashGate } from '@/core/startup/SplashGate';
import { StartupErrorScreen } from '@/core/startup/StartupErrorScreen';
import { keepSplashVisible } from '@/core/startup/splash';
import { DATABASE_NAME, migrateDbIfNeeded } from '@/db/schema';
import { AuthProvider } from '@/features/auth/AuthContext';
import { InviteLinkListener } from '@/features/household/InviteLinkListener';
import { OnboardingGuard } from '@/features/onboarding/OnboardingGuard';
import { SyncRunner } from '@/features/sync/SyncRunner';
import { PurchasesSync } from '@/features/subscription/PurchasesSync';
import { ReminderSync } from '@/features/reminders/ReminderSync';

keepSplashVisible();

export const unstable_settings = {
  // Keep the tabs mounted underneath modals and sheets (also for deep links).
  anchor: '(tabs)',
};

/** Rendered by Expo Router when startup (database init included) throws. */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  return (
    <ThemeProvider>
      <StartupErrorScreen error={error} onRetry={retry} />
    </ThemeProvider>
  );
}

export default function RootLayout() {
  // The native splash stays up (see `keepSplashVisible`) while the bundled serif loads, so titles never flash in a fallback face.
  const areFontsReady = useBrandFonts();
  if (!areFontsReady) return null;

  return (
    <ThemeProvider>
      <NavigationThemeProvider>
        <AuthProvider>
          <Suspense fallback={null}>
            {/* The web file pool cannot hold this schema. The phone keeps gear-os.db. */}
            <SQLiteProvider
              databaseName={Platform.OS === 'web' ? ':memory:' : DATABASE_NAME}
              onInit={migrateDbIfNeeded}
              options={{ enableChangeListener: true }}
              useSuspense>
              <SplashGate />
              <ReminderSync />
              <PurchasesSync />
              <SyncRunner />
              <ThemedStatusBar />
              <InviteLinkListener />
              <RootStack />
              {/* After the stack, so the navigator exists before it redirects. */}
              <OnboardingGuard />
            </SQLiteProvider>
          </Suspense>
        </AuthProvider>
      </NavigationThemeProvider>
    </ThemeProvider>
  );
}
