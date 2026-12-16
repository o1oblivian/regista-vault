import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/PrimaryButton';
import { ThemedView } from '@/components/ThemedView';
import { LINK_HIT_SLOP } from '@/components/hitSlop';
import { Control, LABEL_FONT, Spacing, Typography, useTheme } from '@/core/theme';
import { useValueTourSeen } from '@/db/hooks';
import { setValueTourSeen } from '@/db/repositories/preferences';
import { AuthForm, type AuthMode } from '@/features/auth/AuthForm';
import { setLocalOnly } from '@/features/auth/localOnly';
import { IntroScreen } from '@/features/onboarding/IntroScreen';
import { VaultCrest } from '@/features/vault/components/VaultCrest';

type Stage = 'entry' | AuthMode;

/**
 * The first page whenever nobody is signed in. The very first time, a three-slide tour comes first, so nobody is
 * asked for an account before they have seen what the app does. After that, or once the tour has been skipped: create
 * an account, sign in, or carry on without one.
 *
 * Signing in or creating an account needs no navigation here. The root guard sees the new session and sends the
 * person to account setup, or to the home screen if they finished setup before. "Continue without an account" does
 * the same: account setup first. It does not open the vault until that is finished.
 */
export default function WelcomeScreen() {
  const db = useSQLiteContext();
  const colors = useTheme();
  const { data: tourSeen } = useValueTourSeen();
  const [stage, setStage] = useState<Stage>('entry');

  // Nothing is drawn while the saved answer is read, so the tour never flashes up for someone who has seen it.
  if (tourSeen === undefined) return <ThemedView style={styles.screen} />;
  if (!tourSeen) return <IntroScreen onDone={() => void setValueTourSeen(db)} />;

  return (
    <ThemedView style={styles.screen}>
      <SafeAreaView style={styles.screen}>
        {stage === 'entry' ? (
          <View style={styles.entry}>
            <View style={styles.hero}>
              <VaultCrest width={150} />
              <Text style={[styles.tagline, { color: colors.textSecondary }]}>Your gear, on record.</Text>
            </View>
            <View style={styles.actions}>
              <Text style={[styles.reassure, { color: colors.textSecondary }]}>
                A free account syncs your items and can back them up, photos and documents included. Without an account, they stay on this phone.
              </Text>
              <PrimaryButton label="Create account" onPress={() => setStage('sign-up')} />
              <PrimaryButton
                label="Sign in"
                variant="secondary"
                onPress={() => setStage('sign-in')}
                style={{ borderColor: colors.border }}
              />
              <Pressable accessibilityRole="button" hitSlop={LINK_HIT_SLOP} onPress={() => setLocalOnly(true)}>
                <Text style={[styles.skip, { color: colors.text }]}>Continue without an account</Text>
              </Pressable>
            </View>
          </View>
        ) : (
          <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            <View style={styles.top}>
              <Pressable accessibilityRole="button" hitSlop={LINK_HIT_SLOP} onPress={() => setStage('entry')}>
                <Text style={[styles.topAction, { color: colors.text }]}>Back</Text>
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={styles.formContent} keyboardShouldPersistTaps="handled">
              <AuthForm mode={stage} onChangeMode={setStage} onSuccess={() => undefined} onSkip={() => setLocalOnly(true)} />
            </ScrollView>
          </KeyboardAvoidingView>
        )}
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
    minHeight: Control.height,
  },
  topAction: { fontFamily: LABEL_FONT, fontSize: 12, letterSpacing: 1.4, textTransform: 'uppercase' },
  entry: { flex: 1, justifyContent: 'space-between', paddingHorizontal: Spacing.four, paddingBottom: Spacing.three },
  hero: { flex: 1, justifyContent: 'center', gap: Spacing.three },
  tagline: { ...Typography.serif, fontSize: 20 },
  actions: { gap: Spacing.three, alignItems: 'stretch' },
  reassure: { fontSize: 14, lineHeight: 20 },
  skip: {
    fontFamily: LABEL_FONT,
    fontSize: 12,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    textAlign: 'center',
    paddingVertical: 0,
    height: Control.chip,
  },
  formContent: { padding: Spacing.four, paddingBottom: Spacing.six },
});
