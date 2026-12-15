import { Pressable, StyleSheet, Text, View } from 'react-native';

import { LABEL_FONT, Spacing, useTheme } from '@/core/theme';

interface SampleItemsBannerProps {
  count: number;
  onRemove: () => void;
  busy: boolean;
}

/**
 * Shown above the list while sample items are on the phone: what they are, that they stay on this phone only, and
 * a one-tap way to clear them.
 */
export function SampleItemsBanner({ count, onRemove, busy }: SampleItemsBannerProps) {
  const colors = useTheme();
  const what = count === 1 ? 'a sample item' : `${count} sample items`;

  return (
    <View style={[styles.banner, { borderColor: colors.tones.warning.border, backgroundColor: colors.backgroundElement }]}>
      <Text style={[styles.text, { color: colors.textSecondary }]}>
        {`You are looking at ${what}, so you can see how Regista works. They stay on this phone: they are not synced, backed up, exported, or counted in your totals or free items.`}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Remove the sample items"
        accessibilityState={{ disabled: busy, busy }}
        disabled={busy}
        hitSlop={8}
        onPress={onRemove}
        style={({ pressed }) => [styles.action, { opacity: busy ? 0.45 : pressed ? 0.6 : 1 }]}>
        <Text style={[styles.actionLabel, { color: colors.text }]}>Remove samples</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { marginHorizontal: Spacing.three, borderWidth: 1, padding: Spacing.three, gap: Spacing.two },
  text: { fontSize: 13, lineHeight: 19 },
  action: { alignSelf: 'flex-start', paddingVertical: 4 },
  actionLabel: { fontFamily: LABEL_FONT, fontSize: 12, letterSpacing: 1.4, textTransform: 'uppercase' },
});
