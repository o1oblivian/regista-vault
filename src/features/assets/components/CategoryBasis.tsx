import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useRipple } from '@/components/useRipple';
import { HEADING_FONT, Spacing, Typography, useTheme } from '@/core/theme';
import { CATEGORY_SHORT_LABELS } from '@/domain/assets/categories';
import { haptics } from '@/lib/haptics';
import { formatMoney } from '@/lib/money';
import type { Asset, AssetCategory } from '@/types/asset';

import { computeCategoryBreakdown } from '../logic/categoryBreakdown';

function itemCount(count: number): string {
  return `${count} ${count === 1 ? 'item' : 'items'}`;
}

/**
 * Purchase cost by category, largest first.
 * Categories with nothing in them are left out, so the list is only what this household actually holds.
 */
export function CategoryBasis({
  assets,
  currency,
  onSelect,
}: {
  assets: readonly Asset[];
  currency: string;
  onSelect: (category: AssetCategory) => void;
}) {
  const colors = useTheme();
  const ripple = useRipple();
  const slices = useMemo(() => computeCategoryBreakdown(assets), [assets]);
  const top = slices[0];
  if (!top) return null;

  return (
    <View style={styles.block} accessibilityRole="summary">
      <Text style={[styles.heading, { color: colors.textMuted }]}>By category</Text>
      {slices.map((slice) => {
        const label = CATEGORY_SHORT_LABELS[slice.category];
        const count = itemCount(slice.count);
        const amount = formatMoney(slice.value, currency);
        return (
          <Pressable
            key={slice.category}
            accessibilityRole="button"
            accessibilityLabel={`${label}, ${count}, ${slice.percent} percent, ${amount}. Show these items.`}
            android_ripple={ripple}
            onPress={() => {
              haptics.select();
              onSelect(slice.category);
            }}
            style={({ pressed }) => [styles.row, { opacity: pressed ? 0.7 : 1 }]}>
            <View style={styles.line}>
              <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>
                {label}
              </Text>
              <Text style={[styles.share, { color: colors.textMuted }]}>{count}</Text>
              <Text style={[styles.share, { color: colors.textMuted }]}>{`${slice.percent}%`}</Text>
              <Text style={[styles.amount, { color: colors.text }]}>{amount}</Text>
            </View>
            <View style={[styles.track, { backgroundColor: colors.border }]}>
              <View style={[styles.fill, { width: `${slice.percent}%`, backgroundColor: colors.text }]} />
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: Spacing.two, marginTop: Spacing.three },
  heading: { ...Typography.micro },
  row: { gap: 6, minHeight: 44, justifyContent: 'center' },
  line: { flexDirection: 'row', alignItems: 'baseline', gap: Spacing.two },
  name: { flex: 1, fontSize: 15, lineHeight: 20 },
  share: { fontSize: 12, lineHeight: 16 },
  amount: { ...Typography.tabular, fontFamily: HEADING_FONT, fontSize: 15 },
  track: { height: 2 },
  fill: { height: 2 },
});
