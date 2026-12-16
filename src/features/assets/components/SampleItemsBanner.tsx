import { Pressable, StyleSheet, Text, View } from 'react-native';

import { LABEL_FONT, Spacing, useTheme } from '@/core/theme';

interface SampleItemsBannerProps {
  count: number;
  onRemove: () => void;
  busy: boolean;
}

/**
 * The one banner over the list while sample items are on the phone: what they are, that they stay on this phone only,
 * and a one-tap way to clear them. The rows themselves carry just a small SAMPLE pill.
 */
export function SampleItemsBanner({ count, onRemove, busy }: SampleItemsBannerProps) {
  const colors = useTheme();
  const what = count === 1 ? 'a sample item' : `${count} sample items`;

  return (
    <View style={[styles.banner, { borderColor: colors.border, backgroundColor: colors.backgroundElement }]}>
      <View style={styles.header}>
        <Text style={[styles.eyebrow, { color: colors.textMuted }]}>Sample items</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Remove the sample items"
          accessibilityState={{ disabled: busy, busy }}
          disabled={busy}
          hitSlop={10}
          onPress={onRemove}
          style={({ pressed }) => [{ opacity: busy ? 0.45 : pressed ? 0.6 : 1 }]}>
          <Text style={[styles.action, { color: colors.text }]}>Remove samples</Text>
        </Pressable>
      </View>
      <Text style={[styles.text, { color: colors.textSecondary }]}>
        {`You are looking at ${what}, so you can see how Regista works. They are not synced, backed up, exported, or counted in your free items. Saving an item of your own removes them.`}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { marginHorizontal: Spacing.three, borderWidth: StyleSheet.hairlineWidth, padding: Spacing.three, gap: Spacing.two },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.three },
  eyebrow: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1.8, textTransform: 'uppercase' },
  action: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1.4, textTransform: 'uppercase' },
  text: { fontSize: 13, lineHeight: 19 },
});
