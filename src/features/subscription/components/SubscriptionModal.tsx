import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { Alert, Platform, ScrollView, StyleSheet, Text } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { PrimaryButton } from '@/components/primary-button';
import { Spacing, Typography, useTheme } from '@/core/theme';
import { useActiveSubscription, useBusinessProfile } from '@/db/hooks';
import { getActiveSubscription } from '@/db/repositories/subscriptions';
import { formatShortDate } from '@/lib/dates';
import { manageSubscription, restorePurchases, syncSubscription } from '@/services/purchases/purchasesService';
import { setAccountType } from '@/db/repositories/preferences';
import { planForCrew, type BusinessTrade, type CrewSize } from '@/features/account/businessProfile';
import { cancelActivePlan, groupOfTier, tiersForGroup } from '@/services/subscriptionService';
import type { PlanGroup, SubscriptionTier, SubscriptionTierId } from '@/types/subscription';

import { STARTER_ITEM_LIMIT } from '../planGate';
import { useChoosePlan } from '../useChoosePlan';
import { CommercialFit } from './CommercialFit';
import { InviteModal, type InviteKind } from './InviteModal';
import { billingNote } from '@/services/purchases/storePricing';
import { useStorePrices } from '../useStorePrices';
import { PlanCard } from './PlanCard';
import { PlanSegmentedControl } from './PlanSegmentedControl';

const GROUP_HEADLINE: Readonly<Record<PlanGroup, { title: string; blurb: string }>> = {
  residential: {
    title: 'Protect everything you own',
    blurb: 'Warranty countdowns, service alerts and proof of purchase for the home.',
  },
  industrial: {
    title: 'Keep the business on record',
    blurb: 'Commercial categories, service logs and the accountant pack. A Residential plan cannot file into this list.',
  },
};

interface SubscriptionModalProps {
  /** Runs once a plan is active. Defaults to closing the screen; the add gate passes its own so adding carries on. */
  onChosen?: () => void;
  /** Which list shows first when the account has no plan yet. */
  defaultGroup?: PlanGroup;
}

/**
 * The plan chooser (the Plans screen). Residential and Commercial sit on a sliding segmented control;
 * choosing a plan writes it to the local `subscriptions` table and Settings picks the change up live.
 */
export function SubscriptionModal({ onChosen, defaultGroup }: SubscriptionModalProps = {}) {
  const db = useSQLiteContext();
  const colors = useTheme();
  const { data: active } = useActiveSubscription();
  const picker = useChoosePlan();
  const pricing = useStorePrices();
  const { ownerId, isStoreBilling, canTestLocally } = picker;
  const [invite, setInvite] = useState<InviteKind | null>(null);
  const [pickedGroup, setPickedGroup] = useState<PlanGroup | null>(null);
  const [otherBusy, setOtherBusy] = useState<'cancel' | 'restore' | null>(null);
  const busyTier: SubscriptionTierId | 'cancel' | 'restore' | null = picker.busyTier ?? otherBusy;
  const storedProfile = useBusinessProfile();
  const [tradePick, setTradePick] = useState<BusinessTrade | null>(null);
  const [crewPick, setCrewPick] = useState<CrewSize | null>(null);
  const trade = tradePick ?? storedProfile.trade;
  const crew = crewPick ?? storedProfile.crew;

  const group = pickedGroup ?? (active ? groupOfTier(active.tierId) : (defaultGroup ?? 'residential'));
  const headline = GROUP_HEADLINE[group];

  const choose = async (tier: SubscriptionTier) => {
    if (busyTier) return;
    if (await picker.choose(tier, { trade, crew })) (onChosen ?? router.back)();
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
      Alert.alert('Could not restore purchases', error instanceof Error ? error.message : String(error));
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
      Alert.alert('Could not cancel', error instanceof Error ? error.message : String(error));
    } finally {
      setOtherBusy(null);
    }
  };

  const cancel = () => {
    // A real subscription can only be ended in the store. The local-only test plan is just a row to remove.
    if (isStoreBilling) {
      void manageSubscription();
      return;
    }
    Alert.alert('Cancel plan?', 'This removes your plan from this device. Your items and documents are kept.', [
      { text: 'Keep plan', style: 'cancel' },
      { text: 'Cancel plan', style: 'destructive', onPress: () => void confirmCancel() },
    ]);
  };

  return (
    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <PlanSegmentedControl selected={group} onSelect={setPickedGroup} />

      {/* Re-keyed per group so the cards fade in whenever the segment changes. */}
      <Animated.View key={group} entering={FadeIn.duration(260)} style={styles.group}>
        <Text style={[styles.title, { color: colors.text }]}>{headline.title}</Text>
        <Text style={[styles.blurb, { color: colors.textSecondary }]}>{headline.blurb}</Text>
        <Text style={[styles.allowance, { color: colors.text }]}>
          {`Includes ${STARTER_ITEM_LIMIT} free items. Upgrade on your ${STARTER_ITEM_LIMIT + 1}th item for unlimited assets.`}
        </Text>

        {group === 'industrial' ? (
          <CommercialFit trade={trade} crew={crew} onTrade={setTradePick} onCrew={setCrewPick} />
        ) : null}

        {tiersForGroup(group).map((tier) => (
          <PlanCard
            key={tier.id}
            tier={tier}
            isCurrent={active?.tierId === tier.id}
            isBusy={busyTier === tier.id}
            isDisabled={busyTier !== null && busyTier !== tier.id}
            fits={group === 'industrial' && crew !== null && tier.id === planForCrew(crew)}
            onChoose={choose}
            {...pricing.forTier(tier.id)}
            onAction={(picked) => setInvite(picked.action === 'add-technician' ? 'technician' : 'partner')}
          />
        ))}
      </Animated.View>

      <Text style={[styles.note, Typography.tabular, { color: colors.textMuted }]}>
        {isStoreBilling
          ? billingNote(pricing.prices, Platform.OS === 'ios' ? 'App Store' : 'Google Play')
          : canTestLocally
            ? 'Test build: choosing a plan records it on this device only and nothing is charged.'
            : 'Plans are not available in this build yet. Nothing can be bought or charged.'}
      </Text>

      {isStoreBilling ? (
        <PrimaryButton
          label="Restore purchases"
          variant="secondary"
          onPress={() => void restore()}
          loading={busyTier === 'restore'}
          disabled={busyTier !== null && busyTier !== 'restore'}
        />
      ) : null}

      {active ? (
        <PrimaryButton
          label={isStoreBilling ? 'Manage or cancel in store' : 'Cancel plan'}
          variant="danger"
          onPress={cancel}
          loading={busyTier === 'cancel'}
          disabled={busyTier !== null && busyTier !== 'cancel'}
        />
      ) : null}
      <InviteModal kind={invite} onClose={() => setInvite(null)} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: Spacing.three, gap: Spacing.three, paddingBottom: Spacing.six },
  group: { gap: Spacing.three },
  title: { ...Typography.display, fontSize: 34, lineHeight: 38, textAlign: 'center', marginTop: Spacing.two },
  blurb: { fontSize: 14, lineHeight: 20, textAlign: 'center' },
  allowance: { fontSize: 15, lineHeight: 21, fontWeight: '600', textAlign: 'center', marginBottom: Spacing.one },
  note: { fontSize: 12, lineHeight: 17, textAlign: 'center' },
});
