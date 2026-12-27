import 'react-native-gesture-handler';

import type { ErrorBoundaryProps } from 'expo-router';
import { SQLiteProvider } from 'expo-sqlite';
import { Suspense, useCallback, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { RootStack } from '@/components/navigation/RootStack';
import '@/core/webAlert';
import { NavigationThemeProvider, ThemedStatusBar, ThemeProvider, useBrandFonts } from '@/core/theme';
import { SplashGate } from '@/core/startup/SplashGate';
import { StartupErrorScreen } from '@/core/startup/StartupErrorScreen';
import { keepSplashVisible, SPLASH_BACKGROUND } from '@/core/startup/splash';
import { DATABASE_NAME, migrateDbIfNeeded } from '@/db/schema';
import { AppOpenRunner } from '@/features/analytics/AppOpenRunner';
import { PdfExportPreviewHost } from '@/features/export/PdfExportPreviewHost';
import { AccountOfferRunner } from '@/features/auth/AccountOfferRunner';
import { AuthProvider } from '@/features/auth/AuthContext';
import { InviteLinkListener } from '@/features/household/InviteLinkListener';
import { OnboardingGuard } from '@/features/onboarding/OnboardingGuard';
import { BackupRunner } from '@/features/backup/BackupRunner';
import { SyncRunner } from '@/features/sync/SyncRunner';
import { VaultSessionRunner } from '@/features/vault/VaultSessionRunner';
import { PurchasesSync } from '@/features/subscription/PurchasesSync';
// Defines the reminder button handler as the bundle loads, so a press with the app closed finds it.
import '@/features/reminders/reminderBackground';
import { LanguageBootstrap } from '@/features/settings/LanguageBootstrap';
import { ReminderSync } from '@/features/reminders/ReminderSync';
// Defines the background recall task as the bundle loads, so a background launch finds it.
import '@/features/recalls/recallBackground';
import { RecallSync } from '@/features/recalls/RecallSync';

keepSplashVisible();

export const unstable_settings = {
  // Keep the tabs mounted underneath modals and sheets (also for deep links).
  anchor: '(tabs)',
};

/**
 * Expo Router root Error Boundary. Startup failures (database migrate, a thrown render, a broken
 * preference read) land here with a recovery button instead of a white screen. The error screen
 * also hides the splash so a failed boot cannot leave the logo stuck.
 */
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
  const [rootLaidOut, setRootLaidOut] = useState(false);
  const [languageReady, setLanguageReady] = useState(false);
  const onLanguageReady = useCallback(() => setLanguageReady(true), []);
  if (!areFontsReady) return null;

  return (
    // Black under everything, so the splash never fades over an unpainted or differently coloured window.
    <View style={styles.root} onLayout={() => setRootLaidOut(true)}>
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
                <SplashGate rootLaidOut={rootLaidOut && languageReady} />
                <LanguageBootstrap onReady={onLanguageReady} />
                {languageReady ? (
                  <>
                    <AppOpenRunner />
                    <VaultSessionRunner />
                    <ReminderSync />
                    <RecallSync />
                    <PurchasesSync />
                    <BackupRunner />
                    <SyncRunner />
                    <ThemedStatusBar />
                    <InviteLinkListener />
                    <RootStack />
                    <PdfExportPreviewHost />
                    {/* After the stack, so the navigator exists before it redirects. */}
                    <OnboardingGuard />
                    <AccountOfferRunner />
                  </>
                ) : null}
              </SQLiteProvider>
            </Suspense>
          </AuthProvider>
        </NavigationThemeProvider>
      </ThemeProvider>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: SPLASH_BACKGROUND },
});
