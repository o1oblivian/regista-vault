import { SymbolView } from 'expo-symbols';
import { StyleSheet, Text, View } from 'react-native';

import { PrimaryButton } from '@/components/primary-button';
import { Radius, Spacing, Typography, useTheme } from '@/core/theme';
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
}

/** One plan: micro-badge, name, price, feature checklist and a single call to action. */
export function PlanCard({ tier, isCurrent, isBusy, isDisabled, onChoose, onAction, fits = false }: PlanCardProps) {
  const colors = useTheme();
  const accentBorder = tier.isHighlighted || isCurrent || fits;

  return (
    <View
      accessible
      accessibilityLabel={`${tier.name}, ${formatTierAmount(tier.priceAud)} US dollars per month, ${tier.audience}`}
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
          <Text style={[Typography.micro, { color: colors.accent }]}>CURRENT</Text>
        ) : null}
      </View>

      <Text style={[styles.name, { color: colors.text }]}>{tier.name}</Text>

      <View style={styles.priceRow}>
        <Text style={[styles.amount, Typography.tabular, { color: colors.text }]}>
          {formatTierAmount(tier.priceAud)}
        </Text>
        <Text style={[styles.interval, { color: colors.textSecondary }]}>USD / mo</Text>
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
        disabled={isCurrent || isDisabled}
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
