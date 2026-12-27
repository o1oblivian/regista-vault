import { useRouter } from 'expo-router';
import { memo, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { NoirPanel } from '@/components/NoirPanel';
import { withAlpha } from '@/components/useRipple';
import { Colors, Spacing, Typography, useTheme } from '@/core/theme';
import { useActiveCurrency } from '@/db/hooks';
import { formatMoney } from '@/lib/money';
import type { AssetCategory } from '@/types/asset';

import { buildRibbon, ribbonCaption, ribbonSpokenSummary, type RibbonKey, type RibbonSegment } from '../logic/allocationRibbon';
import { LOCKED_VAULT_BASIS, RECORDED_COST_BASIS, SAMPLE_PREVIEW_BASIS } from '../logic/samplePreview';
import type { PortfolioStats } from '../types';
import { AllocationRibbon, ribbonTitle } from './AllocationRibbon';
import { CostBasisTotal } from './CostBasisTotal';

/**
 * Cost basis at a glance, on the hero panel: the total of recorded purchase prices, the basis line, and
 * the category ribbon that shows where it sits. Dragging across the ribbon turns the headline into that category.
 * The rest of the panel opens the holdings list. The figure counts up once as the view appears.
 */
export const PortfolioStatsHeader = memo(function PortfolioStatsHeader({
  stats,
  preview = false,
  includesLocked = false,
}: {
  stats: PortfolioStats;
  /** The figure and the chart are the sample items, because the vault has nothing of the owner's yet. */
  preview?: boolean;
  /** The figure also counts items in the locked Luxury Vault, which the chart leaves out. */
  includesLocked?: boolean;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const currency = useActiveCurrency();
  const segments = useMemo(() => buildRibbon(stats.breakdown), [stats.breakdown]);
  const [focusedKey, setFocusedKey] = useState<RibbonKey | null>(null);
  const focused = focusedKey === null ? null : (segments.find((segment) => segment.key === focusedKey) ?? null);

  const basis = preview ? SAMPLE_PREVIEW_BASIS : includesLocked ? LOCKED_VAULT_BASIS : RECORDED_COST_BASIS;
  const split = segments.length > 0 ? ` ${ribbonSpokenSummary(segments, ribbonTitle)}.` : '';
  const openHoldings = (category: AssetCategory | null) =>
    router.push(category ? { pathname: '/value', params: { category } } : '/value');

  // The panel's own tap is a layer behind the content, not a wrapper around it: the legend rows are buttons too,
  // and buttons inside a button are invalid on the web and hidden from VoiceOver on iOS.
  return (
    <NoirPanel style={styles.ledger}>
      <Pressable
        onPress={() => router.push('/value')}
        accessibilityRole="button"
        accessibilityLabel={`${t('assets.costBasis')} ${formatMoney(stats.totalValue, currency)}.${split} ${basis}. See every holding.`}
        style={({ pressed }) => [StyleSheet.absoluteFill, pressed && styles.pressed]}
      />
      <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Headline value={stats.totalValue} focused={focused} basis={basis} />
      </View>
      <AllocationRibbon segments={segments} focusedKey={focusedKey} onFocusChange={setFocusedKey} onOpen={openHoldings} />
    </NoirPanel>
  );
});

function Headline({ value, focused, basis }: { value: number; focused: RibbonSegment | null; basis: string }) {
  const { t } = useTranslation();
  const colors = useTheme();
  const currency = useActiveCurrency();

  return (
    <View style={styles.headline}>
      <Text style={[styles.ledgerLabel, { color: colors.textSecondary }]}>{focused ? ribbonTitle(focused) : t('assets.costBasis')}</Text>
      {focused ? (
        <Text style={[styles.ledgerValue, { color: colors.text }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
          {formatMoney(Math.round(focused.value), currency)}
          <Text style={[styles.currency, { color: colors.textSecondary }]}>{` ${currency}`}</Text>
        </Text>
      ) : (
        <CostBasisTotal
          value={value}
          currency={currency}
          valueStyle={[styles.ledgerValue, { color: colors.text }]}
          codeStyle={[styles.currency, { color: colors.textSecondary }]}
        />
      )}
      <Text style={[styles.basis, { color: colors.textMuted }]}>{focused ? ribbonCaption(focused) : basis}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  ledger: { paddingHorizontal: Spacing.three, paddingVertical: Spacing.four, gap: Spacing.three },
  pressed: { backgroundColor: withAlpha(Colors.dark.text, 0.06) },
  headline: { gap: Spacing.one },
  ledgerLabel: { ...Typography.serif, fontSize: 17 },
  ledgerValue: { ...Typography.display, fontSize: 36, lineHeight: 44, letterSpacing: 0.5 },
  currency: { ...Typography.heading, fontSize: 14, letterSpacing: 1 },
  basis: { fontSize: 13, lineHeight: 18 },
});
