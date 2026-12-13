import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text } from 'react-native';

import { PrimaryButton } from '@/components/PrimaryButton';
import { ThemedView } from '@/components/ThemedView';
import { Spacing, Typography, useTheme } from '@/core/theme';
import { completeAuthLink } from '@/services/auth/authService';

/**
 * Where email confirmation and password reset links land. Signs the person in from the link, then sends a
 * password reset on to choosing a new password and everything else home.
 */
export default function AuthCallbackScreen() {
  const colors = useTheme();
  const url = Linking.useLinkingURL();
  const handled = useRef<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    if (!url || handled.current === url) return;
    handled.current = url;

    void completeAuthLink(url).then((result) => {
      if (!result.ok) setProblem(result.message);
      else router.replace(result.recovery ? '/new-password' : '/');
    });
  }, [url]);

  return (
    <ThemedView style={styles.screen}>
      {problem ? (
        <>
          <Text style={[styles.message, { color: colors.text }]}>{problem}</Text>
          <PrimaryButton label="Back to Regista" variant="secondary" onPress={() => router.replace('/')} />
        </>
      ) : (
        <ActivityIndicator color={colors.text} />
      )}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.four, gap: Spacing.four },
  message: { ...Typography.serif, fontSize: 18, textAlign: 'center' },
});
