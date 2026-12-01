import { StyleSheet } from 'react-native';

import { PrimaryButton } from '@/components/primary-button';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/core/theme';

import { useHideSplashOnMount } from './splash';

interface StartupErrorScreenProps {
  error: Error;
  onRetry: () => void;
}

export function StartupErrorScreen({ error, onRetry }: StartupErrorScreenProps) {
  useHideSplashOnMount();

  return (
    <ThemedView style={styles.container}>
      <ThemedText type="subtitle">Regista couldn&apos;t start</ThemedText>
      <ThemedText themeColor="textSecondary">{error.message}</ThemedText>
      <PrimaryButton label="Try again" onPress={onRetry} style={styles.retry} />
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    padding: Spacing.four,
    gap: Spacing.three,
  },
  retry: { alignSelf: 'flex-start' },
});
