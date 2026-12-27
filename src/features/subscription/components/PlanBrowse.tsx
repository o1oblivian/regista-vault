import { SymbolView } from 'expo-symbols';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Radius, Spacing, Typography, useTheme, useThemeScheme } from '@/core/theme';
import { useActiveCurrency } from '@/db/hooks';
import { SUBSCRIPTION_TIERS, formatTierAmount } from '@/domain/subscription/tiers';
import { offeringCurrency, priceDisplay } from '@/services/purchases/storePricing';
import type { SubscriptionTierId } from '@/types/subscription';

import { useHouseholdTier } from '../householdEntitlementStore';
import { includedTone, planTone } from '../planAccents';
import { PLAN_BIOMETRIC_NOTE, planBrowseStatus } from '../planLayout';
import { useActiveSubscription } from '../usePlan';
import { useStorePrices } from '../useStorePrices';
import { PlanDeviceLine } from './PlanSummary';
import { PriceContextLine } from './PriceContextLine';

const SCOPE_KEYS: Record<SubscriptionTierId, string> = {
  RESIDENTIAL_SINGLE: 'subscription.planScopeSingle',
  RESIDENTIAL_DUO: 'subscription.planScopeDuo',
  INDUSTRIAL_SOLO: 'subscription.planScopeSolo',
  INDUSTRIAL_FLEET: 'subscription.planScopeFleet',
};

/**
 * Every plan, for reading only. No purchase, subscribe, change, or end control: opening a card does nothing.
 */
export function PlanBrowse() {
  const { t } = useTranslation();
  const colors = useTheme();
  const scheme = useThemeScheme();
  const insets = useSafeAreaInsets();
  const included = includedTone(scheme);
  const currency = useActiveCurrency();
  const pricing = useStorePrices();
  const { data: active, isLoading: planLoading } = useActiveSubscription();
  const inherited = useHouseholdTier();
  const storeCode = offeringCurrency(pricing.prices);
  const tagsReady = inherited !== undefined && !planLoading;

  return (
    <ScrollView contentContainerStyle={[styles.content, { paddingBottom: Spacing.six + insets.bottom }]} showsVerticalScrollIndicator={false}>
      {pricing.status === 'loading' ? null : <PriceContextLine currency={storeCode ?? currency} viaStore={storeCode !== null} />}

      {SUBSCRIPTION_TIERS.map((tier, index) => {
        const previous = index > 0 ? SUBSCRIPTION_TIERS[index - 1] : undefined;
        const offer = pricing.forTier(tier.id);
        const price =
          offer.priceState === 'loading'
            ? { amount: '…', interval: '' }
            : offer.priceState === 'unavailable'
              ? { amount: '–', interval: t('subscription.notInStoreYet') }
              : priceDisplay(tier, offer.storePrice, formatTierAmount, currency);
        const status = tagsReady ? planBrowseStatus(tier.id, active?.tierId ?? null, inherited ?? null) : null;
        const statusLabel = status === 'Current' ? t('subscription.current') : status === 'Included' ? t('subscription.included') : null;
        const scopeLabel = t(SCOPE_KEYS[tier.id]);
        const tone = planTone(tier.group, scheme);
        const spoken = `${tier.name}${statusLabel ? `, ${statusLabel}` : ''}, ${price.amount} ${price.interval}, ${scopeLabel}`;

        return (
          <View key={tier.id} style={styles.slice}>
            {!previous || previous.group !== tier.group ? (
              <Text style={[Typography.micro, styles.group, { color: tone.label }]}>
                {tier.group === 'residential' ? t('subscription.residential') : t('subscription.commercial')}
              </Text>
            ) : null}
            <View
              accessible
              accessibilityLabel={spoken}
              style={[
                styles.card,
                {
                  backgroundColor: colors.backgroundElement,
                  borderColor: colors.border,
                  borderTopColor: tone.edge,
                  borderRadius: Radius.panel,
                },
              ]}>
              <View style={styles.badgeRow}>
                <Text style={[Typography.micro, styles.badge, { color: tone.label }]} numberOfLines={1}>
                  {tier.badge.toUpperCase()}
                </Text>
                {statusLabel === t('subscription.included') ? (
                  <View style={[styles.included, { backgroundColor: included.fill, borderColor: included.edge }]}>
                    <Text style={[styles.includedText, { color: included.label }]}>{statusLabel}</Text>
                  </View>
                ) : statusLabel ? (
                  <Text style={[styles.status, { color: colors.textSecondary }]}>{statusLabel}</Text>
                ) : null}
              </View>

              <Text style={[styles.name, { color: colors.text }]}>{tier.name}</Text>

              <View style={styles.priceRow}>
                <Text style={[styles.amount, Typography.tabular, { color: colors.text }]}>{price.amount}</Text>
                {price.interval ? <Text style={[styles.interval, { color: colors.textSecondary }]}>{price.interval}</Text> : null}
              </View>
              <Text style={[styles.scope, { color: colors.textSecondary }]}>{scopeLabel}</Text>

              <View style={[styles.features, { borderTopColor: colors.border }]}>
                {tier.features.map((feature) => (
                  <View key={feature} style={styles.feature}>
                    <SymbolView name={{ ios: 'checkmark', android: 'check' }} tintColor={tone.mark} size={14} />
                    <Text style={[styles.featureText, { color: colors.text }]}>{feature}</Text>
                  </View>
                ))}
              </View>

              <PlanDeviceLine />
              <Text style={[styles.privacy, { color: colors.textSecondary }]}>{PLAN_BIOMETRIC_NOTE}</Text>
            </View>
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: Spacing.three, gap: Spacing.three, paddingBottom: Spacing.six },
  slice: { gap: Spacing.two },
  group: { marginTop: Spacing.one },
  card: {
    gap: Spacing.two,
    padding: Spacing.four,
    borderWidth: StyleSheet.hairlineWidth,
    borderTopWidth: 2,
  },
  badgeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  badge: { flexShrink: 1 },
  status: { fontSize: 13, lineHeight: 18, fontWeight: '600' },
  included: {
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  includedText: { fontSize: 12, lineHeight: 16, fontWeight: '700', letterSpacing: 0.3 },
  name: { ...Typography.display, fontSize: 28, lineHeight: 32 },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: Spacing.two },
  amount: { ...Typography.display, fontSize: 36, lineHeight: 40, letterSpacing: -0.5 },
  interval: { fontSize: 14, fontWeight: '600' },
  scope: { fontSize: 14, lineHeight: 20 },
  features: {
    gap: Spacing.two,
    marginTop: Spacing.one,
    paddingTop: Spacing.three,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  feature: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.two },
  featureText: { flex: 1, fontSize: 15, lineHeight: 21 },
  privacy: { fontSize: 14, lineHeight: 20 },
});
