import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { PrimaryButton } from '@/components/primary-button';
import { Spacing, Typography, useTheme } from '@/core/theme';
import { useActiveSubscription } from '@/db/hooks';
import { setBusinessTrade, setCrewSize } from '@/db/repositories/preferences';
import { CREW_LABELS, preferenceTradeFor, tradeLabel } from '@/features/account/businessProfile';
import { useAuth } from '@/features/auth/AuthContext';
import { StepScreen } from '@/features/onboarding/components/StepScreen';
import { missingStepForPlan, readOnboardingAnswers } from '@/features/onboarding/onboardingParams';
import { buildProfileFields } from '@/features/onboarding/profileFields';
import { completeOnboarding } from '@/services/profileService';
import { findTier, groupOfTier } from '@/services/subscriptionService';

/**
 * Slice 5: the last step. It shows what was chosen, then "Open my vault" saves the answers and the plan to the profile
 * on the phone and on Supabase, sets `onboarding_completed`, and replaces the screen with the home tabs. Until that
 * button works nothing is marked complete, so a person who quits here comes back to setup.
 */
export default function CompleteStep() {
  const db = useSQLiteContext();
  const colors = useTheme();
  const { status, user } = useAuth();
  const params = useLocalSearchParams<{ account?: string; trade?: string; crew?: string }>();
  const answers = readOnboardingAnswers(params);
  const { data: active } = useActiveSubscription();
  const [isSaving, setIsSaving] = useState(false);

  const redirectTo = missingStepForPlan(answers);
  if (redirectTo) return <Redirect href={redirectTo} />;

  const commercial = answers.account === 'business';
  const ownerId = status === 'signedIn' && user ? user.id : '';
  // Only a plan in the chosen group counts: an old Residential plan is not what a Commercial account just picked.
  const tierId = active && groupOfTier(active.tierId) === (commercial ? 'industrial' : 'residential') ? active.tierId : null;
  const planName = tierId ? findTier(tierId).name : null;

  const open = async () => {
    if (isSaving || ownerId === '' || !answers.account) return;
    setIsSaving(true);
    try {
      if (commercial && answers.trade && answers.crew) {
        await setBusinessTrade(db, preferenceTradeFor(answers.trade));
        await setCrewSize(db, answers.crew);
      }
      await completeOnboarding(
        db,
        ownerId,
        buildProfileFields({ account: answers.account, trade: answers.trade, crew: answers.crew, tierId })
      );
      router.replace('/(tabs)');
    } catch (error) {
      Alert.alert('Could not finish setup', error instanceof Error ? error.message : String(error));
      setIsSaving(false);
    }
  };

  const total = commercial ? 4 : 3;
  const lines: { label: string; value: string }[] = [
    { label: 'Account', value: commercial ? 'Commercial' : 'Residential' },
    ...(commercial && answers.trade && answers.crew
      ? [
          { label: 'Trade', value: tradeLabel(answers.trade) },
          { label: 'Who will use it', value: CREW_LABELS[answers.crew] },
        ]
      : []),
    { label: 'Plan', value: planName ?? 'None yet' },
  ];

  return (
    <StepScreen
      step={`Step ${total} of ${total}`}
      title="You are set up"
      body={
        planName
          ? 'Your vault is ready. You can change any of this later in Settings.'
          : 'Your vault is ready to look around. A plan is needed the first time you add an item, and you can choose one then or in Settings.'
      }
      footer={
        <>
          <PrimaryButton label="Open my vault" onPress={() => void open()} loading={isSaving} disabled={ownerId === ''} />
          <PrimaryButton label="Back" variant="secondary" onPress={router.back} disabled={isSaving} />
        </>
      }>
      <View style={styles.summary}>
        {lines.map((line) => (
          <View key={line.label} style={[styles.row, { borderColor: colors.border }]}>
            <Text style={[styles.label, { color: colors.textSecondary }]}>{line.label}</Text>
            <Text style={[styles.value, { color: colors.text }]}>{line.value}</Text>
          </View>
        ))}
      </View>
    </StepScreen>
  );
}

const styles = StyleSheet.create({
  summary: { gap: 0 },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.three,
    paddingVertical: Spacing.three,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  label: { ...Typography.micro },
  value: { fontSize: 16, flexShrink: 1, textAlign: 'right' },
});
