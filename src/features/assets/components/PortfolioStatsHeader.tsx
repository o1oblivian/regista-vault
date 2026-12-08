import { useRouter } from 'expo-router';
import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { NoirPanel } from '@/components/NoirPanel';
import { Spacing, Typography, useTheme } from '@/core/theme';
import { useActiveCurrency } from '@/db/hooks';

import type { PortfolioStats } from '../types';
import { CollectionGrowthChart } from './CollectionGrowthChart';
import { CostBasisTotal } from './CostBasisTotal';

/**
 * Cost basis at a glance, on the black panel: the total of recorded purchase prices, the basis line, and
 * the step chart. The whole panel opens the holdings list. The figure counts up once as the view appears.
 */
export const PortfolioStatsHeader = memo(function PortfolioStatsHeader({ stats }: { stats: PortfolioStats }) {
  const router = useRouter();

  return (
    <Pressable
      onPress={() => router.push('/value')}
      accessibilityRole="button"
      accessibilityLabel="Cost basis. Based on recorded purchase cost. See every holding."
      style={({ pressed }) => pressed && { opacity: 0.85 }}>
      <NoirPanel style={styles.ledger}>
        <Headline value={stats.totalValue} />
        <CollectionGrowthChart points={stats.growth} />
      </NoirPanel>
    </Pressable>
  );
});

function Headline({ value }: { value: number }) {
  const colors = useTheme();
  const currency = useActiveCurrency();

  return (
    <View style={styles.headline}>
      <Text style={[styles.ledgerLabel, { color: colors.textSecondary }]}>Cost basis</Text>
      <CostBasisTotal
        value={value}
        currency={currency}
        valueStyle={[styles.ledgerValue, { color: colors.text }]}
        codeStyle={[styles.currency, { color: colors.textSecondary }]}
      />
      <Text style={[styles.basis, { color: colors.textMuted }]}>Based on recorded purchase cost</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  ledger: { paddingHorizontal: Spacing.three, paddingVertical: Spacing.four, gap: Spacing.three },
  headline: { gap: Spacing.one },
  ledgerLabel: { ...Typography.serif, fontSize: 17 },
  ledgerValue: { ...Typography.display, fontSize: 36, lineHeight: 44, letterSpacing: 0.5 },
  currency: { ...Typography.heading, fontSize: 14, letterSpacing: 1 },
  basis: { fontSize: 13, lineHeight: 18 },
});
