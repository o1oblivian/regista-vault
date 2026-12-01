import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { NoirPanel } from '@/components/NoirPanel';
import { Spacing, Typography, useTheme } from '@/core/theme';
import { useActiveCurrency } from '@/db/hooks';
import { useCountUp } from '@/hooks/use-count-up';
import { formatMoney } from '@/lib/money';

import type { PortfolioStats } from '../types';
import { CollectionGrowthChart } from './CollectionGrowthChart';

/**
 * The collection at a glance, as a full-bleed black panel: total at purchase cost (counted up on first
 * view) and its growth over time. Filtering lives in the list's own category row.
 */
export function PortfolioStatsHeader({ stats }: { stats: PortfolioStats }) {
  const router = useRouter();

  return (
    <Pressable
      onPress={() => router.push('/value')}
      accessibilityRole="button"
      accessibilityLabel="Collection value. See every item and its price."
      style={({ pressed }) => pressed && { opacity: 0.85 }}>
      <NoirPanel style={styles.ledger}>
        <Headline stats={stats} />
        <CollectionGrowthChart points={stats.growth} />
      </NoirPanel>
    </Pressable>
  );
}

function Headline({ stats }: { stats: PortfolioStats }) {
  const colors = useTheme();

  return (
    <View style={styles.headline}>
      <Text style={[styles.ledgerLabel, { color: colors.textSecondary }]}>Collection value</Text>
      <TotalValue value={stats.totalValue} />
      <Text style={[styles.basis, { color: colors.textMuted }]}>AT PURCHASE COST  ·  SEE ALL ITEMS  →</Text>
    </View>
  );
}

/** Isolated so the per-frame count-up re-renders only this text, not the chart or the list header. */
function TotalValue({ value }: { value: number }) {
  const colors = useTheme();
  const shown = useCountUp(value);
  const currency = useActiveCurrency();


  return (
    <Text
      accessibilityLabel={formatMoney(value, currency)}
      style={[styles.ledgerValue, { color: colors.text }]}
      numberOfLines={1}
      adjustsFontSizeToFit
      minimumFontScale={0.6}>
      {formatMoney(Math.round(shown), currency)}
      <Text style={[styles.currency, { color: colors.textSecondary }]}>{` ${currency}`}</Text>
    </Text>
  );
}

const styles = StyleSheet.create({
  ledger: { paddingHorizontal: Spacing.three + 4, paddingVertical: Spacing.four, gap: 24 },
  headline: { gap: 4 },
  ledgerLabel: { ...Typography.serif, fontSize: 17 },
  ledgerValue: { ...Typography.display, fontSize: 36, lineHeight: 46, letterSpacing: 0.5 },
  currency: { ...Typography.heading, fontSize: 14, letterSpacing: 1 },
  basis: { ...Typography.micro, fontSize: 10 },
});
