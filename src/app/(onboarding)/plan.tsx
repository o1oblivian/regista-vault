import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { Alert, Platform, StyleSheet, Text, View } from 'react-native';

import { PrimaryButton } from '@/components/primary-button';
import { Spacing, Typography, useTheme } from '@/core/theme';
import { useActiveSubscription } from '@/db/hooks';
import { getActiveSubscription } from '@/db/repositories/subscriptions';
import { planForCrew } from '@/features/account/businessProfile';
import { useAuth } from '@/features/auth/AuthContext';
import { StepScreen } from '@/features/onboarding/components/StepScreen';
import { finishSetup } from '@/features/onboarding/finishSetup';
import { missingStepForPlan, readOnboardingAnswers } from '@/features/onboarding/onboardingParams';
import { PlanCard } from '@/features/subscription/components/PlanCard';
import { useChoosePlan } from '@/features/subscription/useChoosePlan';
import { STARTER_ITEM_LIMIT } from '@/features/subscription/planGate';
import { useStorePrices } from '@/features/subscription/useStorePrices';
import { billingNote } from '@/services/purchases/storePricing';
import { restorePurchases, syncSubscription } from '@/services/purchases/purchasesService';
import { groupOfTier, tiersForGroup } from '@/services/subscriptionService';
import type { SubscriptionTier } from '@/types/subscription';

/**
 * Slice 4: only the plans for the account type chosen earlier (Residential Solo or Duo, Commercial Solo or Fleet).
 * A Commercial account has the plan that matches its crew highlighted. Choosing a plan, continuing with the one already
 * on the account, or skipping for now all save the answers, mark setup finished, and open the vault.
 */
export default function PlanStep() {
  const db = useSQLiteContext();
  const colors = useTheme();
  const { status, user } = useAuth();
  const userId = status === 'signedIn' && user ? user.id : null;
  const params = useLocalSearchParams<{ account?: string; trade?: string; crew?: string }>();
  const answers = readOnboardingAnswers(params);
  const { data: active } = useActiveSubscription();
  const picker = useChoosePlan();
  const pricing = useStorePrices();
  const [isRestoring, setIsRestoring] = useState(false);
  const [isFinishing, setIsFinishing] = useState(false);

  const redirectTo = missingStepForPlan(answers);
  if (redirectTo) return <Redirect href={redirectTo} />;

  const commercial = answers.account === 'business';
  const group = commercial ? 'industrial' : 'residential';
  const activeInGroup = active !== null && active !== undefined && groupOfTier(active.tierId) === group;
  const busy = picker.busyTier !== null || isRestoring || isFinishing;

  /** Saves the answers, marks setup finished, and opens the vault. Nothing is saved before this, so Back changes nothing. */
  const goToFinish = async () => {
    if (isFinishing) return;
    setIsFinishing(true);
    try {
      const activeNow = await getActiveSubscription(db, userId ?? '');
      const tierId = activeNow && groupOfTier(activeNow.tierId) === group ? activeNow.tierId : null;
      await finishSetup(db, userId, answers, tierId);
      router.replace('/(tabs)');
    } catch (error) {
      Alert.alert('Could not finish setup', error instanceof Error ? error.message : String(error));
      setIsFinishing(false);
    }
  };

  const choose = async (tier: SubscriptionTier) => {
    if (busy) return;
    const chosen = await picker.choose(tier, { trade: answers.trade, crew: answers.crew });
    if (chosen) await goToFinish();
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
      await syncSubscription(db, picker.ownerId, result.customerInfo);
      if (await getActiveSubscription(db, picker.ownerId)) await goToFinish();
      else Alert.alert('No plan found', 'There is no plan on your store account to restore. Choose a plan above.');
    } catch (error) {
      Alert.alert('Could not restore purchases', error instanceof Error ? error.message : String(error));
    } finally {
      setIsRestoring(false);
    }
  };

  const total = commercial ? 3 : 2;
  const fitTier = commercial && answers.crew ? planForCrew(answers.crew) : null;

  return (
    <StepScreen
      step={`Step ${total} of ${total}`}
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
            <PrimaryButton label={`Continue with ${active.name}`} onPress={() => void goToFinish()} disabled={busy} />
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
            quiet={tier.id !== (fitTier ?? (commercial ? null : 'RESIDENTIAL_DUO'))}
            onChoose={(picked) => void choose(picked)}
            {...pricing.forTier(tier.id)}
          />
        ))}
      </View>
      <Text style={[styles.note, Typography.tabular, { color: colors.textMuted }]}>
        {picker.isStoreBilling
          ? billingNote(pricing.prices, Platform.OS === 'ios' ? 'App Store' : 'Google Play')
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
      {!activeInGroup ? <PrimaryButton label="Skip for now" variant="secondary" onPress={() => void goToFinish()} disabled={busy} /> : null}
      {!activeInGroup ? (
        <Text style={[styles.note, { color: colors.textMuted }]}>
          {`No plan needed to start: add your first ${STARTER_ITEM_LIMIT} items free. A plan removes that limit.`}
        </Text>
      ) : null}
    </StepScreen>
  );
}

const styles = StyleSheet.create({
  cards: { gap: Spacing.three },
  note: { fontSize: 12, lineHeight: 17, textAlign: 'center' },
});
