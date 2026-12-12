import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/primary-button';
import { LINK_HIT_SLOP } from '@/components/hitSlop';
import { ThemedView } from '@/components/themed-view';
import { LABEL_FONT, Spacing, Typography, useTheme } from '@/core/theme';
import { AuthForm, type AuthMode } from '@/features/auth/AuthForm';
import { setLocalOnly } from '@/features/auth/localOnly';
import { VaultCrest } from '@/features/vault/components/VaultCrest';

type Stage = 'entry' | AuthMode;

/**
 * The first page whenever nobody is signed in: create an account, sign in, or carry on without one.
 *
 * Signing in or creating an account needs no navigation here. The root guard sees the new session and sends the
 * person to the intro, or to the home screen if they finished setup before. "Continue without an account" does the
 * same: the intro, then account setup, then plans. It does not open the vault until that is finished.
 */
export default function WelcomeScreen() {
  const colors = useTheme();
  const [stage, setStage] = useState<Stage>('entry');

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
    minHeight: 44,
  },
  topAction: { fontFamily: LABEL_FONT, fontSize: 12, letterSpacing: 1.4, textTransform: 'uppercase' },
  entry: { flex: 1, justifyContent: 'space-between', paddingHorizontal: Spacing.four, paddingBottom: Spacing.three },
  hero: { flex: 1, justifyContent: 'center', gap: Spacing.three },
  tagline: { ...Typography.serif, fontSize: 20 },
  actions: { gap: Spacing.three, alignItems: 'stretch' },
  skip: {
    fontFamily: LABEL_FONT,
    fontSize: 12,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    textAlign: 'center',
    paddingVertical: 10,
  },
  formContent: { padding: Spacing.four, paddingBottom: Spacing.six },
});
