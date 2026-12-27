import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/PrimaryButton';
import { Spacing, Typography, useTheme, useThemeScheme } from '@/core/theme';
import { useActiveCurrency, useBusinessProfile } from '@/db/hooks';
import { setAccountType } from '@/db/repositories/preferences';
import { getActiveSubscription } from '@/db/repositories/subscriptions';
import { type BusinessTrade } from '@/domain/account/businessProfile';
import { STARTER_ITEM_LIMIT, findTier, formatTierAmount, groupOfTier, tiersForGroup } from '@/domain/subscription/tiers';
import { useHousehold } from '@/features/household/useHousehold';
import { formatShortDate } from '@/lib/dates';
import { errorMessage } from '@/lib/errorMessage';
import { hostedPaywallAvailable } from '@/services/purchases/paywallService';
import { manageSubscription, restorePurchases, syncSubscription } from '@/services/purchases/purchasesService';
import { billingNote, offeringCurrency, planPriceLabel } from '@/services/purchases/storePricing';
import { cancelActivePlan } from '@/services/purchases/subscriptionService';
import type { PlanGroup, SubscriptionTier, SubscriptionTierId } from '@/types/subscription';

import { useHouseholdTier } from '../householdEntitlementStore';
import { planTone } from '../planAccents';
import {
  changePlanWarning,
  endPlanWarning,
  linkedAccountLine,
  planChanges,
  planHasLinkedAccount,
  planIncludes,
} from '../planLayout';
import { useChoosePlan } from '../useChoosePlan';
import { useActiveSubscription } from '../usePlan';
import { useStorePrices } from '../useStorePrices';
import { TradePrompt } from './CommercialFit';
import { LinkedPlan } from './LinkedPlan';
import { PlanCard } from './PlanCard';
import { PlanManager } from './PlanManager';
import { PlanSegmentedControl } from './PlanSegmentedControl';
import { PriceContextLine } from './PriceContextLine';
import { RevenueCatPaywallModal } from './RevenueCatPaywallModal';

const GROUP_HEADLINE: Readonly<Record<PlanGroup, { title: string; blurb: string }>> = {
  residential: {
    title: 'Protect everything you own',
    blurb: 'Keep every item you own on record, with no limit. Duo lets a partner share the same collection.',
  },
  industrial: {
    title: 'Keep the business on record',
    blurb: 'Commercial categories for equipment, kept apart from the household list. A Residential plan cannot file into this list.',
  },
};

/**
 * Plans. An account with no plan sees the shop, with one filled button on the plan worth choosing.
 * An account that already has a plan sees that plan, the renewal date, and a quiet way to change or end it.
 * A partner or technician can read the same plan, including the lock and how data is kept.
 * They cannot change it, end it, or buy another one while the owner still has them linked.
 */
function readPlanGroup(value: string | string[] | undefined): PlanGroup | null {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw === 'industrial' || raw === 'residential' ? raw : null;
}

export function SubscriptionModal() {
  const { t } = useTranslation();
  const db = useSQLiteContext();
  const colors = useTheme();
  const scheme = useThemeScheme();
  const insets = useSafeAreaInsets();
  const contentStyle = [styles.content, { paddingBottom: Spacing.six + insets.bottom }];
  const params = useLocalSearchParams<{ group?: string }>();
  const { data: active, isLoading: planLoading } = useActiveSubscription();
  const currency = useActiveCurrency();
  const inherited = useHouseholdTier();
  const householdSource = useHousehold();
  const picker = useChoosePlan();
  const pricing = useStorePrices();
  const { ownerId, isStoreBilling, canTestLocally } = picker;
  const [pickedGroup, setPickedGroup] = useState<PlanGroup | null>(() => readPlanGroup(params.group));
  const [pendingTrade, setPendingTrade] = useState<SubscriptionTier | null>(null);
  const [paywallUnavailable, setPaywallUnavailable] = useState(false);
  const dismissPaywall = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)');
  }, []);
  const fallbackToCustomPlans = useCallback(() => setPaywallUnavailable(true), []);
  const [otherBusy, setOtherBusy] = useState<'cancel' | 'restore' | null>(null);
  const busyTier: SubscriptionTierId | 'cancel' | 'restore' | null = picker.busyTier ?? otherBusy;
  const storedProfile = useBusinessProfile();
  const [tradePick, setTradePick] = useState<BusinessTrade | null>(null);
  const trade = tradePick ?? storedProfile.trade;

  const group = pickedGroup ?? (active ? groupOfTier(active.tierId) : 'residential');
  const headline = GROUP_HEADLINE[group];
  const filledId: SubscriptionTierId = group === 'residential' ? 'RESIDENTIAL_DUO' : 'INDUSTRIAL_FLEET';

  const finish = async (tier: SubscriptionTier, tradeId: BusinessTrade | null) => {
    if (busyTier) return;
    const crew = tier.id === 'INDUSTRIAL_FLEET' ? 'crew' : tier.id === 'INDUSTRIAL_SOLO' ? 'individual' : null;
    if (await picker.choose(tier, { trade: tradeId, crew })) {
      setPendingTrade(null);
      router.back();
    }
  };

  const choose = (tier: SubscriptionTier) => {
    if (busyTier) return;
    if (tier.group === 'industrial' && !trade) {
      setPendingTrade(tier);
      return;
    }
    void finish(tier, trade);
  };

  const restore = async () => {
    if (busyTier) return;
    setOtherBusy('restore');
    try {
      const result = await restorePurchases();
      if (!result.ok) {
        if (!result.cancelled) Alert.alert('Could not restore purchases', result.message);
        return;
      }
      if (ownerId !== '') await syncSubscription(db, ownerId, result.customerInfo);
      const activePlan = ownerId === '' ? null : await getActiveSubscription(db, ownerId);
      if (activePlan) {
        Alert.alert('Purchases restored', `${activePlan.name} is active and renews ${formatShortDate(activePlan.renewsAt)}.`);
      } else {
        Alert.alert('No plan found', 'There is no active plan on this store account.');
      }
    } catch (error) {
      Alert.alert('Could not restore purchases', errorMessage(error));
    } finally {
      setOtherBusy(null);
    }
  };

  const confirmCancel = async () => {
    setOtherBusy('cancel');
    try {
      await cancelActivePlan(db, ownerId);
      await setAccountType(db, 'personal');
      router.back();
    } catch (error) {
      Alert.alert('Could not end the plan', errorMessage(error));
    } finally {
      setOtherBusy(null);
    }
  };

  const members = householdSource.household
    ? householdSource.household.members
    : householdSource.loading || householdSource.problem
      ? null
      : [];
  const linked = active ? planHasLinkedAccount(members, findTier(active.tierId).maxScreens) : false;

  const end = () => {
    if (isStoreBilling) {
      void manageSubscription();
      return;
    }
    Alert.alert('End plan?', endPlanWarning(linked), [
      { text: 'Keep plan', style: 'cancel' },
      { text: 'End plan', style: 'destructive', onPress: () => void confirmCancel() },
    ]);
  };

  const pickTier = (tierId: SubscriptionTierId) => {
    if (!active || busyTier) return;
    const next = findTier(tierId);
    Alert.alert(`Change to ${next.name}?`, changePlanWarning(active.name, linked, next.group !== groupOfTier(active.tierId)), [
      { text: 'Keep plan', style: 'cancel' },
      { text: 'Change plan', onPress: () => choose(next) },
    ]);
  };

  const storeCode = offeringCurrency(pricing.prices);
  const priceContext =
    pricing.status === 'loading' ? null : <PriceContextLine currency={storeCode ?? currency} viaStore={storeCode !== null} />;
  const translate = t as unknown as (key: string, options?: Record<string, string | number>) => string;
  const priceTag = (tierId: SubscriptionTierId): string => {
    const offer = pricing.forTier(tierId);
    if (offer.priceState === 'loading') return '…';
    if (offer.priceState === 'unavailable') return t('subscription.notInStoreYet');
    return planPriceLabel(findTier(tierId), offer.storePrice, formatTierAmount, currency);
  };

  const note = isStoreBilling
    ? billingNote(pricing.prices, Platform.OS === 'ios' ? 'App Store' : 'Google Play', translate)
    : canTestLocally
      ? 'Test build: choosing a plan records it on this device only and nothing is charged.'
      : 'Plans are not available in this build yet. Nothing can be bought or charged.';

  const seatLine = linkedAccountLine({
    planMax: inherited ? findTier(inherited).maxScreens : active ? findTier(active.tierId).maxScreens : 1,
    memberCount: householdSource.household ? householdSource.household.members.length : null,
    householdMax: householdSource.household?.maxLinked ?? null,
  });

  const stillLooking = !inherited && (inherited === undefined || planLoading || householdSource.loading) && !active;
  if (stillLooking) return null;

  if (pendingTrade) {
    return (
      <ScrollView contentContainerStyle={contentStyle} showsVerticalScrollIndicator={false}>
        <TradePrompt
          planName={pendingTrade.name}
          trade={tradePick}
          onTrade={setTradePick}
          onContinue={() => void finish(pendingTrade, tradePick)}
          onSkip={() => void finish(pendingTrade, null)}
          busy={picker.busyTier === pendingTrade.id}
        />
      </ScrollView>
    );
  }

  if (inherited) {
    return (
      <ScrollView contentContainerStyle={contentStyle} showsVerticalScrollIndicator={false}>
        {priceContext}
        <LinkedPlan tierId={inherited} seatLine={seatLine} priceLine={priceTag(inherited)} />
      </ScrollView>
    );
  }

  if (active) {
    const tier = findTier(active.tierId);
    return (
      <ScrollView contentContainerStyle={contentStyle} showsVerticalScrollIndicator={false}>
        {priceContext}
        <PlanManager
          name={active.name}
          group={tier.group}
          priceLine={`${priceTag(tier.id)} · renews ${formatShortDate(active.renewsAt)}`}
          seatLine={seatLine}
          includes={planIncludes(tier.id)}
          changes={planChanges(tier.id, priceTag)}
          onPickTier={pickTier}
          endWarning={endPlanWarning(linked)}
          endLabel={isStoreBilling ? 'Manage or cancel in store' : 'End plan'}
          onEnd={end}
          endBusy={busyTier === 'cancel'}
          actionsDisabled={busyTier !== null}
          note={note}
        />
        {isStoreBilling ? (
          <PrimaryButton
            label="Restore purchases"
            variant="secondary"
            onPress={() => void restore()}
            loading={busyTier === 'restore'}
            disabled={busyTier !== null && busyTier !== 'restore'}
          />
        ) : null}
      </ScrollView>
    );
  }

  if (hostedPaywallAvailable() && !paywallUnavailable) {
    return (
      <RevenueCatPaywallModal
        visible
        onDismiss={dismissPaywall}
        onUnavailable={fallbackToCustomPlans}
      />
    );
  }

  return (
    <ScrollView contentContainerStyle={contentStyle} showsVerticalScrollIndicator={false}>
      {priceContext}
      <PlanSegmentedControl selected={group} onSelect={setPickedGroup} />

      <Animated.View key={group} entering={FadeIn.duration(260)} style={styles.group}>
        <View style={[styles.categoryRule, { backgroundColor: planTone(group, scheme).edge }]} />
        <Text style={[styles.title, { color: colors.text }]}>{headline.title}</Text>
        <Text style={[styles.blurb, { color: colors.textSecondary }]}>{headline.blurb}</Text>
        <Text style={[styles.allowance, { color: colors.text }]}>
          {`Your first ${STARTER_ITEM_LIMIT} items are free. A plan removes that limit.`}
        </Text>

        {tiersForGroup(group).map((tier) => (
          <PlanCard
            key={tier.id}
            tier={tier}
            isCurrent={false}
            isBusy={busyTier === tier.id}
            isDisabled={busyTier !== null && busyTier !== tier.id}
            quiet={tier.id !== filledId}
            onChoose={choose}
            {...pricing.forTier(tier.id)}
          />
        ))}
      </Animated.View>

      <Text style={[styles.note, Typography.tabular, { color: colors.textMuted }]}>{note}</Text>

      {isStoreBilling ? (
        <PrimaryButton
          label="Restore purchases"
          variant="secondary"
          onPress={() => void restore()}
          loading={busyTier === 'restore'}
          disabled={busyTier !== null && busyTier !== 'restore'}
        />
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: Spacing.three, gap: Spacing.three, paddingBottom: Spacing.six },
  group: { gap: Spacing.three },
  categoryRule: { alignSelf: 'center', width: 36, height: 2, marginTop: Spacing.two },
  title: { ...Typography.display, fontSize: 34, lineHeight: 38, textAlign: 'center' },
  blurb: { fontSize: 14, lineHeight: 20, textAlign: 'center' },
  allowance: { fontSize: 15, lineHeight: 21, fontWeight: '600', textAlign: 'center', marginBottom: Spacing.one },
  note: { fontSize: 12, lineHeight: 17, textAlign: 'center' },
});
