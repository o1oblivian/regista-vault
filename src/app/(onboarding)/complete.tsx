import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { PrimaryButton } from '@/components/PrimaryButton';
import { Spacing, Typography, useTheme } from '@/core/theme';
import { CREW_LABELS, tradeLabel } from '@/domain/account/businessProfile';
import { findTier, groupOfTier } from '@/domain/subscription/tiers';
import { useAuth } from '@/features/auth/AuthContext';
import { StepScreen } from '@/features/onboarding/components/StepScreen';
import { finishSetup } from '@/features/onboarding/finishSetup';
import { missingStepForPlan, readOnboardingAnswers } from '@/features/onboarding/onboardingParams';
import { STARTER_ITEM_LIMIT } from '@/features/subscription/planGate';
import { useActiveSubscription } from '@/features/subscription/usePlan';
import { errorMessage } from '@/lib/errorMessage';

/**
 * Kept for a direct link. The plan step is what normally finishes setup and opens the vault. This screen shows the
 * same summary and saves the same way, including for someone who continued without an account.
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
  const userId = status === 'signedIn' && user ? user.id : null;
  // Only a plan in the chosen group counts: an old Residential plan is not what a Commercial account just picked.
  const tierId = active && groupOfTier(active.tierId) === (commercial ? 'industrial' : 'residential') ? active.tierId : null;
  const planName = tierId ? findTier(tierId).name : null;

  const open = async () => {
    if (isSaving || !answers.account) return;
    setIsSaving(true);
    try {
      await finishSetup(db, userId, answers, tierId);
      router.replace('/(tabs)');
    } catch (error) {
      Alert.alert('Could not finish setup', errorMessage(error));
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
      step={total}
      total={total}
      title="You are set up"
      body={
        planName
          ? 'Your vault is ready. You can change any of this later in Settings.'
          : `Your vault is ready. Your first ${STARTER_ITEM_LIMIT} items are free; choose a plan any time in Settings to remove the limit.`
      }
      footer={
        <>
          <PrimaryButton label="Open my vault" onPress={() => void open()} loading={isSaving} />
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
