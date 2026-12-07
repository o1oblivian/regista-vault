import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { HEADING_FONT, Spacing, Typography, useTheme } from '@/core/theme';
import { formatMoney } from '@/lib/money';
import type { Asset } from '@/types/asset';

import { CATEGORY_LABELS, CATEGORY_SHORT_LABELS } from '../categories';
import { computeCategoryBreakdown } from '../logic/categoryBreakdown';

/**
 * Purchase cost by category, largest first. The first row is where most of the recorded cost sits.
 * Categories with nothing in them are left out, so the list is only what this household actually holds.
 */
export function CategoryBasis({ assets, currency }: { assets: readonly Asset[]; currency: string }) {
  const colors = useTheme();
  const slices = useMemo(() => computeCategoryBreakdown(assets), [assets]);
  const top = slices[0];
  if (!top) return null;

  return (
    <View style={styles.block} accessibilityRole="summary">
      <Text style={[styles.lead, { color: colors.text }]}>
        {`Most is in ${CATEGORY_LABELS[top.category]}.`}
      </Text>
      <Text style={[styles.heading, { color: colors.textMuted }]}>By category</Text>
      {slices.map((slice) => (
        <View key={slice.category} style={styles.row}>
          <View style={styles.line}>
            <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>
              {CATEGORY_SHORT_LABELS[slice.category]}
            </Text>
            <Text style={[styles.share, { color: colors.textMuted }]}>{`${slice.percent}%`}</Text>
            <Text style={[styles.amount, { color: colors.text }]}>{formatMoney(slice.value, currency, true)}</Text>
          </View>
          <View style={[styles.track, { backgroundColor: colors.border }]}>
            <View style={[styles.fill, { width: `${slice.percent}%`, backgroundColor: colors.text }]} />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: Spacing.two, marginTop: Spacing.three },
  lead: { fontFamily: HEADING_FONT, fontSize: 16, lineHeight: 22 },
  heading: { ...Typography.micro },
  row: { gap: 6 },
  line: { flexDirection: 'row', alignItems: 'baseline', gap: Spacing.two },
  name: { flex: 1, fontSize: 15, lineHeight: 20 },
  share: { fontSize: 12, lineHeight: 16 },
  amount: { ...Typography.tabular, fontFamily: HEADING_FONT, fontSize: 15 },
  track: { height: 2 },
  fill: { height: 2 },
});
