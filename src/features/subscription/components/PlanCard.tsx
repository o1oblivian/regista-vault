import { SymbolView } from 'expo-symbols';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { PrimaryButton } from '@/components/PrimaryButton';
import { Radius, Spacing, Typography, useTheme, useThemeScheme } from '@/core/theme';
import { useActiveCurrency } from '@/db/hooks';
import { formatAccounts, formatTierAmount } from '@/domain/subscription/tiers';
import { priceDisplay, type StorePrice } from '@/services/purchases/storePricing';
import type { SubscriptionTier } from '@/types/subscription';

import { planTone } from '../planAccents';

interface PlanCardProps {
  tier: SubscriptionTier;
  isCurrent: boolean;
  isBusy: boolean;
  isDisabled: boolean;
  onChoose: (tier: SubscriptionTier) => void;
  /** A quieter button, for a plan that is not the one this screen is recommending. */
  quiet?: boolean;
  /** The commercial plan that matches the crew size they just chose. */
  fits?: boolean;
  /** What the store charges for this plan. Absent until it loads (or when purchases are unavailable). */
  storePrice?: StorePrice;
  /**
   * Set only when the store is the source of truth. `loading` shows a placeholder rather than a built-in figure that
   * might be wrong; `unavailable` means the store has no product for this plan, so it cannot be chosen.
   */
  priceState?: 'loading' | 'unavailable';
}

/** One plan: micro-badge, name, price, feature checklist and a single call to action. */
export function PlanCard({ tier, isCurrent, isBusy, isDisabled, onChoose, quiet = false, fits = false, storePrice, priceState }: PlanCardProps) {
  const { t } = useTranslation();
  const colors = useTheme();
  const tone = planTone(tier.group, useThemeScheme());
  const currency = useActiveCurrency();
  const accentBorder = tier.isHighlighted || isCurrent || fits;
  const known = priceDisplay(tier, storePrice, formatTierAmount, currency);
  const price =
    priceState === 'loading'
      ? { amount: '…', interval: t('subscription.gettingStorePrice'), spoken: `${tier.name}, ${t('subscription.gettingStorePrice')}` }
      : priceState === 'unavailable'
        ? { amount: '–', interval: t('subscription.notInStoreYet'), spoken: `${tier.name}, ${t('subscription.notInStoreYet')}` }
        : known;

  return (
    <View
      accessible
      accessibilityLabel={`${price.spoken}, ${tier.audience}`}
      style={[
        styles.card,
        {
          backgroundColor: colors.backgroundElement,
          borderColor: accentBorder ? colors.accent : colors.border,
          borderTopColor: tone.edge,
          borderWidth: accentBorder ? 1.5 : StyleSheet.hairlineWidth,
          borderTopWidth: 2,
        },
      ]}>
      <View style={styles.badgeRow}>
        <Text
          style={[Typography.micro, { color: tone.label }, styles.badge]}
          numberOfLines={1}>
          {tier.badge.toUpperCase()}
        </Text>
        {fits ? <Text style={[Typography.micro, { color: colors.accent }]}>{t('subscription.fitsYou').toUpperCase()}</Text> : null}
        {isCurrent ? (
          <Text style={[Typography.micro, { color: colors.accent }]}>{t('subscription.active').toUpperCase()}</Text>
        ) : null}
      </View>

      <Text style={[styles.name, { color: colors.text }]}>{tier.name}</Text>

      <View style={styles.priceRow}>
        <Text style={[styles.amount, Typography.tabular, { color: colors.text }]} adjustsFontSizeToFit numberOfLines={1}>
          {price.amount}
        </Text>
        <Text style={[styles.interval, { color: colors.textSecondary }]}>{price.interval}</Text>
      </View>
      <Text style={[styles.screens, { color: colors.textMuted }]}>{formatAccounts(tier.maxScreens)}</Text>

      <View style={[styles.features, { borderTopColor: colors.border }]}>
        {tier.features.map((feature) => (
          <View key={feature} accessible accessibilityLabel={feature} style={styles.feature}>
            <SymbolView
              name={{ ios: 'checkmark', android: 'check' }}
              tintColor={tone.mark}
              size={14}
              style={styles.check}
            />
            <Text style={[styles.featureText, { color: colors.text }]}>{feature}</Text>
          </View>
        ))}
      </View>

      <PrimaryButton
        label={isCurrent ? t('subscription.currentPlan') : tier.callToAction}
        variant={isCurrent || quiet ? 'secondary' : 'primary'}
        disabled={isCurrent || isDisabled || priceState === 'unavailable'}
        loading={isBusy}
        onPress={() => onChoose(tier)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: Spacing.two,
    padding: Spacing.four - 4,
    borderRadius: Radius.panel,
  },
  badgeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  badge: { flexShrink: 1 },
  name: { ...Typography.display, fontSize: 28, lineHeight: 32 },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: Spacing.two },
  amount: { ...Typography.display, fontSize: 44, lineHeight: 48, letterSpacing: -1 },
  interval: { fontSize: 14, fontWeight: '600' },
  screens: { fontSize: 12, fontWeight: '500' },
  features: {
    gap: Spacing.two + 2,
    marginVertical: Spacing.two,
    paddingTop: Spacing.three,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  feature: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.two + 2 },
  check: { marginTop: 3, width: 14, height: 14 },
  featureText: { flex: 1, fontSize: 14, lineHeight: 20 },
});
