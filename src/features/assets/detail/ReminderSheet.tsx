import { useState } from 'react';
import { Alert, Linking, StyleSheet, Text } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { InfoRow } from '@/components/InfoRow';
import { PrimaryButton } from '@/components/primary-button';
import { Spacing, useTheme } from '@/core/theme';
import { useReminderSchedule } from '@/db/hooks';
import { WARRANTY_LEAD_DAYS } from '@/features/reminders/reminderPlan';
import { DEFAULT_SCHEDULE, formatTimeLabel, type ReminderSchedule } from '@/features/reminders/reminderSchedule';
import { requestReminderPermission } from '@/features/reminders/scheduler';
import { addDaysIso, daysBetweenIso, formatShortDate, todayIso } from '@/lib/dates';
import { haptics } from '@/lib/haptics';
import type { Asset } from '@/types/asset';

/** What Regista will remind about for one item, and the switch that lets the phone deliver the alerts. */
export function reminderRows(
  asset: Pick<Asset, 'warrantyEndDate' | 'nextServiceDate'>,
  today: string,
  schedule: ReminderSchedule = DEFAULT_SCHEDULE
) {
  const rows: { label: string; value: string }[] = [];
  const warrantyOpen = daysBetweenIso(today, asset.warrantyEndDate) >= 0;
  for (const lead of WARRANTY_LEAD_DAYS) {
    const date = addDaysIso(asset.warrantyEndDate, -lead);
    rows.push({
      label: `${lead} days before warranty ends`,
      value: !warrantyOpen ? 'Warranty ended' : daysBetweenIso(today, date) > 0 ? formatShortDate(date) : 'Date passed',
    });
  }
  if (asset.nextServiceDate) {
    const lead = Math.max(...schedule.offsets);
    const date = addDaysIso(asset.nextServiceDate, -lead);
    rows.push({
      label: 'Next service',
      value: `${formatShortDate(asset.nextServiceDate)} (alerts ${daysBetweenIso(today, date) > 0 ? `from ${formatShortDate(date)}` : 'on the day'})`,
    });
  } else {
    rows.push({ label: 'Next service', value: 'None scheduled' });
  }
  return rows;
}

export function ReminderSheet({ asset, visible, onClose }: { asset: Asset; visible: boolean; onClose: () => void }) {
  const colors = useTheme();
  const { data: schedule } = useReminderSchedule();
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);

  const allow = async () => {
    setBusy(true);
    try {
      const granted = await requestReminderPermission();
      setAllowed(granted);
      if (granted) haptics.success();
    } catch (error) {
      Alert.alert('Could not turn on reminders', error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheet visible={visible} title="Reminders" onClose={onClose}>
      <Text style={[styles.hint, { color: colors.textSecondary }]}>
        Regista sets these alerts on this phone for you, at {formatTimeLabel((schedule ?? DEFAULT_SCHEDULE).defaultTime)} unless you change it, and keeps them in step when dates change. They are local notifications, so they work offline.
      </Text>
      {reminderRows(asset, todayIso(), schedule ?? DEFAULT_SCHEDULE).map((row) => (
        <InfoRow key={row.label} label={row.label} value={row.value} />
      ))}
      {allowed === true ? (
        <Text style={[styles.hint, { color: colors.text }]}>Notifications are on for Regista.</Text>
      ) : (
        <PrimaryButton label="Allow notifications" onPress={() => void allow()} loading={busy} />
      )}
      {allowed === false ? (
        <>
          <Text style={[styles.hint, { color: colors.danger }]}>
            Notifications are off for Regista, so no alert can be delivered. Turn them on in Settings.
          </Text>
          <PrimaryButton label="Open Settings" variant="secondary" onPress={() => void Linking.openSettings()} />
        </>
      ) : null}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  hint: { fontSize: 14, lineHeight: 20, marginBottom: Spacing.one },
});
