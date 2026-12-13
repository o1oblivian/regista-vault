import { SymbolView } from 'expo-symbols';
import { StyleSheet, Text, View } from 'react-native';

import { Spacing, Typography, useTheme } from '@/core/theme';

import { PrimaryButton } from './PrimaryButton';

interface StudioEmptyStateProps {
  title: string;
  hint: string;
  /** A single pill action. Omit it when there is nothing sensible to offer. */
  actionLabel?: string;
  onAction?: () => void;
}

const BADGE = 64;

/** Empty list placeholder: a square hairline frame, two lines of copy and at most one action button. */
export function StudioEmptyState({ title, hint, actionLabel, onAction }: StudioEmptyStateProps) {
  const colors = useTheme();

  return (
    <View style={styles.container}>
      <View
        style={[styles.badge, { backgroundColor: colors.backgroundElement, borderColor: colors.border }]}
        accessible={false}>
        <SymbolView name={{ ios: 'tray', android: 'inbox' }} tintColor={colors.textSecondary} size={26} />
      </View>
      <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
      <Text style={[styles.hint, { color: colors.textSecondary }]}>{hint}</Text>
      {actionLabel && onAction ? (
        <PrimaryButton label={actionLabel} onPress={onAction} style={styles.action} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.five,
    paddingTop: Spacing.five,
    paddingBottom: Spacing.four,
  },
  badge: {
    width: BADGE,
    height: BADGE,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { ...Typography.heading, fontSize: 20, marginTop: Spacing.two },
  hint: { fontSize: 15, lineHeight: 22, textAlign: 'center', maxWidth: 300 },
  action: { marginTop: Spacing.three, minWidth: 200 },
});
