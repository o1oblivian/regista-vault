import { StyleSheet, Text, View } from 'react-native';

import { Spacing, useTheme } from '@/core/theme';
import { linkedPlanNotice, linkedPlanPays, linkedPlanStatus, planIncludes } from '@/features/subscription/planLayout';
import { findTier } from '@/services/subscriptionService';
import type { SubscriptionTierId } from '@/types/subscription';

import { PlanDeviceLine, PlanSummary } from './PlanSummary';

interface LinkedPlanProps {
  tierId: SubscriptionTierId;
  seatLine: string;
  /** The shared plan's price with its currency code, when one is known. */
  priceLine?: string;
}

/**
 * The Plans screen for a partner or technician. They can read what the shared plan covers.
 * The owner is the only one who can change it, end it, or buy another.
 */
export function LinkedPlan({ tierId, seatLine, priceLine }: LinkedPlanProps) {
  const colors = useTheme();
  const tier = findTier(tierId);
  const shared = linkedPlanStatus(seatLine);

  return (
    <View style={styles.block}>
      <PlanSummary
        name={tier.name}
        group={tier.group}
        included
        status={priceLine ? `${priceLine} · ${shared}` : shared}
        detail={linkedPlanPays()}
        includes={planIncludes(tierId)}
      />
      <PlanDeviceLine />
      <Text style={[styles.notice, { color: colors.textSecondary }]}>{linkedPlanNotice()}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: Spacing.three },
  notice: { fontSize: 14, lineHeight: 20 },
});
