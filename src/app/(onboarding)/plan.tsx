import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { PrimaryButton } from '@/components/primary-button';
import { Spacing, Typography, useTheme } from '@/core/theme';
import { useActiveSubscription } from '@/db/hooks';
import { getActiveSubscription } from '@/db/repositories/subscriptions';
import { planForCrew } from '@/features/account/businessProfile';
import { StepScreen } from '@/features/onboarding/components/StepScreen';
import { answersToParams, missingStepForPlan, readOnboardingAnswers } from '@/features/onboarding/onboardingParams';
import { PlanCard } from '@/features/subscription/components/PlanCard';
import { useChoosePlan } from '@/features/subscription/useChoosePlan';
import { restorePurchases, syncSubscription } from '@/services/purchases/purchasesService';
import { groupOfTier, tiersForGroup } from '@/services/subscriptionService';
import type { SubscriptionTier } from '@/types/subscription';

/**
 * Slice 4: only the plans for the account type chosen earlier (Residential Solo or Duo, Commercial Solo or Fleet).
 * A Commercial account has the plan that matches its crew highlighted. Choosing a plan, continuing with the one already
 * on the account, or skipping for now all lead to the last step, which saves everything.
 */
export default function PlanStep() {
  const db = useSQLiteContext();
  const colors = useTheme();
  const params = useLocalSearchParams<{ account?: string; trade?: string; crew?: string }>();
  const answers = readOnboardingAnswers(params);
  const { data: active } = useActiveSubscription();
  const picker = useChoosePlan();
  const [isRestoring, setIsRestoring] = useState(false);

  const redirectTo = missingStepForPlan(answers);
  if (redirectTo) return <Redirect href={redirectTo} />;

  const commercial = answers.account === 'business';
  const group = commercial ? 'industrial' : 'residential';
  const activeInGroup = active !== null && active !== undefined && groupOfTier(active.tierId) === group;
  const busy = picker.busyTier !== null || isRestoring;

  /** On to the last step, which saves the answers and the plan. Nothing is saved yet, so Back changes nothing. */
  const goToFinish = () => router.push({ pathname: '/complete', params: answersToParams(answers) });

  const choose = async (tier: SubscriptionTier) => {
    if (busy) return;
    const chosen = await picker.choose(tier, { trade: answers.trade, crew: answers.crew });
    if (chosen) goToFinish();
  };

  const restore = async () => {
    if (busy) return;
    setIsRestoring(true);
    try {
      const result = await restorePurchases();
      if (!result.ok) {
        if (!result.cancelled) Alert.alert('Could not restore purchases', result.message);
        return;
      }
      await syncSubscription(db, picker.ownerId);
      if (await getActiveSubscription(db, picker.ownerId)) goToFinish();
      else Alert.alert('No plan found', 'There is no plan on your store account to restore. Choose a plan above.');
    } finally {
      setIsRestoring(false);
    }
  };

  const total = commercial ? 4 : 3;
  const fitTier = commercial && answers.crew ? planForCrew(answers.crew) : null;

  return (
    <StepScreen
      step={`Step ${total - 1} of ${total}`}
      title={commercial ? 'Choose a Commercial plan' : 'Choose a Residential plan'}
      body={
        commercial
          ? 'Commercial categories, GST and the accountant pack. Residential plans are not shown here.'
          : 'Household categories, warranty alerts and proof of purchase. Commercial plans are not shown here.'
      }
      footer={
        // Only what must always be in reach stays pinned, so the plan cards keep the room.
        <>
          {activeInGroup && active ? (
            <PrimaryButton label={`Continue with ${active.name}`} onPress={goToFinish} disabled={busy} />
          ) : null}
          <PrimaryButton label="Back" variant="secondary" onPress={router.back} disabled={busy} />
        </>
      }>
      <View style={styles.cards}>
        {tiersForGroup(group).map((tier) => (
          <PlanCard
            key={tier.id}
            tier={tier}
            isCurrent={active?.tierId === tier.id}
            isBusy={picker.busyTier === tier.id}
            isDisabled={busy && picker.busyTier !== tier.id}
            fits={fitTier === tier.id}
            onChoose={(picked) => void choose(picked)}
          />
        ))}
      </View>
      <Text style={[styles.note, Typography.tabular, { color: colors.textMuted }]}>
        {picker.isStoreBilling
          ? 'Billed monthly through your App Store or Google Play account. It renews until you cancel in your store settings.'
          : picker.canTestLocally
            ? 'Test build: choosing a plan records it on this device only and nothing is charged.'
            : ''}
      </Text>
      {!picker.canChoose && !activeInGroup ? (
        <Text style={[styles.note, { color: colors.textMuted }]}>
          Plans cannot be bought in this build yet. Skip for now and choose one later in Settings.
        </Text>
      ) : null}
      {picker.isStoreBilling && !activeInGroup ? (
        <PrimaryButton label="Restore purchases" variant="secondary" onPress={() => void restore()} loading={isRestoring} disabled={busy && !isRestoring} />
      ) : null}
      {!activeInGroup ? <PrimaryButton label="Skip for now" variant="secondary" onPress={goToFinish} disabled={busy} /> : null}
      {!activeInGroup ? (
        <Text style={[styles.note, { color: colors.textMuted }]}>
          You can look around without a plan. One is needed the first time you add an item.
        </Text>
      ) : null}
    </StepScreen>
  );
}

const styles = StyleSheet.create({
  cards: { gap: Spacing.three },
  note: { fontSize: 12, lineHeight: 17, textAlign: 'center' },
});
