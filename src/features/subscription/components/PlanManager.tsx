import { StyleSheet, Text, View } from 'react-native';

import { PrimaryButton } from '@/components/primary-button';
import { SettingGroup, SettingRow } from '@/components/SettingRow';
import { Spacing, useTheme } from '@/core/theme';
import type { PlanChange } from '@/features/subscription/planLayout';
import type { PlanGroup, SubscriptionTierId } from '@/types/subscription';

import { PlanDeviceLine, PlanSummary } from './PlanSummary';

interface PlanManagerProps {
  name: string;
  group: PlanGroup;
  priceLine: string;
  seatLine: string;
  includes: readonly string[];
  changes: readonly PlanChange[];
  onPickTier: (tierId: SubscriptionTierId) => void;
  endWarning: string;
  endLabel: string;
  onEnd: () => void;
  endBusy: boolean;
  actionsDisabled: boolean;
  note: string | null;
}

/** The Plans screen once an account already has a plan: the plan card, then a quiet way to change or end it. */
export function PlanManager({
  name,
  group,
  priceLine,
  seatLine,
  includes,
  changes,
  onPickTier,
  endWarning,
  endLabel,
  onEnd,
  endBusy,
  actionsDisabled,
  note,
}: PlanManagerProps) {
  const colors = useTheme();

  return (
    <View style={styles.block}>
      <PlanSummary name={name} group={group} status={priceLine} detail={seatLine} includes={includes} />
      <PlanDeviceLine />

      <SettingGroup title="Change plan">
        {changes.map((change) => (
          <SettingRow
            key={change.tierId}
            title={change.title}
            subtitle={change.subtitle}
            onPress={actionsDisabled ? undefined : () => onPickTier(change.tierId)}
          />
        ))}
      </SettingGroup>

      <Text style={[styles.warning, { color: colors.textSecondary }]}>{endWarning}</Text>
      <PrimaryButton label={endLabel} variant="danger" onPress={onEnd} loading={endBusy} disabled={actionsDisabled && !endBusy} />
      {note ? <Text style={[styles.note, { color: colors.textMuted }]}>{note}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: Spacing.three },
  warning: { fontSize: 14, lineHeight: 20 },
  note: { fontSize: 12, lineHeight: 17, textAlign: 'center' },
});
