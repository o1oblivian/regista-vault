import { SymbolView } from 'expo-symbols';
import { StyleSheet, Text, View } from 'react-native';

import { PrimaryButton } from '@/components/primary-button';
import { Radius, Spacing, Typography, useTheme } from '@/core/theme';
import { priceDisplay, type StorePrice } from '@/services/purchases/storePricing';
import { formatScreens, formatTierAmount } from '@/services/subscriptionService';
import type { SubscriptionTier } from '@/types/subscription';

interface PlanCardProps {
  tier: SubscriptionTier;
  isCurrent: boolean;
  isBusy: boolean;
  isDisabled: boolean;
  onChoose: (tier: SubscriptionTier) => void;
  /** Called for the plan's extra button (Invite Partner, Add Technician). */
  onAction?: (tier: SubscriptionTier) => void;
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
export function PlanCard({ tier, isCurrent, isBusy, isDisabled, onChoose, onAction, fits = false, storePrice, priceState }: PlanCardProps) {
  const colors = useTheme();
  const accentBorder = tier.isHighlighted || isCurrent || fits;
  const known = priceDisplay(tier, storePrice, formatTierAmount);
  const price =
    priceState === 'loading'
      ? { amount: '…', interval: 'getting the store price', spoken: `${tier.name}, getting the store price` }
      : priceState === 'unavailable'
        ? { amount: '–', interval: 'not in the store yet', spoken: `${tier.name}, not available in the store yet` }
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
          borderWidth: accentBorder ? 1.5 : StyleSheet.hairlineWidth,
        },
      ]}>
      <View style={styles.badgeRow}>
        <Text
          style={[Typography.micro, { color: tier.isHighlighted ? colors.accent : colors.textMuted }, styles.badge]}
          numberOfLines={1}>
          {tier.badge.toUpperCase()}
        </Text>
        {fits ? <Text style={[Typography.micro, { color: colors.accent }]}>FITS YOU</Text> : null}
        {isCurrent ? (
          <Text style={[Typography.micro, { color: colors.accent }]}>ACTIVE</Text>
        ) : null}
      </View>

      <Text style={[styles.name, { color: colors.text }]}>{tier.name}</Text>

      <View style={styles.priceRow}>
        <Text style={[styles.amount, Typography.tabular, { color: colors.text }]} adjustsFontSizeToFit numberOfLines={1}>
          {price.amount}
        </Text>
        <Text style={[styles.interval, { color: colors.textSecondary }]}>{price.interval}</Text>
      </View>
      <Text style={[styles.screens, { color: colors.textMuted }]}>{formatScreens(tier.maxScreens)}</Text>

      <View style={[styles.features, { borderTopColor: colors.border }]}>
        {tier.features.map((feature) => (
          <View key={feature} accessible accessibilityLabel={feature} style={styles.feature}>
            <SymbolView
              name={{ ios: 'checkmark', android: 'check' }}
              tintColor={colors.tones.success.foreground}
              size={14}
              style={styles.check}
            />
            <Text style={[styles.featureText, { color: colors.text }]}>{feature}</Text>
          </View>
        ))}
      </View>

      <PrimaryButton
        label={isCurrent ? 'Current plan' : tier.callToAction}
        variant={isCurrent ? 'secondary' : 'primary'}
        disabled={isCurrent || isDisabled || priceState === 'unavailable'}
        loading={isBusy}
        onPress={() => onChoose(tier)}
      />
      {tier.action && onAction ? (
        <PrimaryButton
          label={tier.action === 'invite-partner' ? 'Invite Partner' : 'Add Technician'}
          variant="secondary"
          onPress={() => onAction(tier)}
        />
      ) : null}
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
