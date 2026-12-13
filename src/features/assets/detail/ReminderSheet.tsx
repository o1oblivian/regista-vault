import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { Alert, Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { InfoRow } from '@/components/InfoRow';
import { PrimaryButton } from '@/components/PrimaryButton';
import { useRipple } from '@/components/useRipple';
import { Radius, Spacing, useTheme } from '@/core/theme';
import { useAssetMaintenance, useReminderOverrides, useReminderSchedule, useWarrantyReminderLeads } from '@/db/hooks';
import { setWarrantyReminderLeads, updateReminderOverride } from '@/db/repositories/reminderSettings';
import {
  DEFAULT_SCHEDULE,
  formatTimeLabel,
  type ItemReminderOverride,
  type ReminderSchedule,
} from '@/domain/reminders/reminderSchedule';
import {
  WARRANTY_DAY_CHOICES,
  WARRANTY_LEAD_DAYS,
  isStandardWarrantyLeads,
  toggleWarrantyLead,
  warrantyLeadsFor,
} from '@/domain/reminders/warrantyReminders';
import { requestReminderPermission } from '@/features/reminders/scheduler';
import { addDaysIso, daysBetweenIso, formatShortDate, todayIso } from '@/lib/dates';
import { errorMessage } from '@/lib/errorMessage';
import { haptics } from '@/lib/haptics';
import type { Asset } from '@/types/asset';

function serviceIsCustom(override: ItemReminderOverride | undefined): boolean {
  return Boolean(override && (override.offsets || override.defaultTime || override.stageTimes || override.quickTimes));
}

/** What Regista will remind about for one item, and the switch that lets the phone deliver the alerts. */
export function reminderRows(
  asset: Pick<Asset, 'warrantyEndDate' | 'nextServiceDate'>,
  today: string,
  schedule: ReminderSchedule = DEFAULT_SCHEDULE,
  warrantyLeads: readonly number[] = WARRANTY_LEAD_DAYS
) {
  const rows: { label: string; value: string }[] = [];
  const warrantyOpen = daysBetweenIso(today, asset.warrantyEndDate) >= 0;
  for (const lead of warrantyLeads) {
    const date = addDaysIso(asset.warrantyEndDate, -lead);
    rows.push({
      label: `${lead} ${lead === 1 ? 'day' : 'days'} before warranty ends`,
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
  const db = useSQLiteContext();
  const colors = useTheme();
  const ripple = useRipple();
  const { data: schedule } = useReminderSchedule();
  const { data: warrantySaved } = useWarrantyReminderLeads();
  const { data: overrides } = useReminderOverrides();
  const { data: records } = useAssetMaintenance(asset.id);
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);

  const ready = warrantySaved !== undefined && overrides !== undefined;
  const leads = warrantyLeadsFor(warrantySaved, asset.id);
  const pending = (records ?? []).filter((record) => !record.completedDate);
  const custom = !isStandardWarrantyLeads(leads) || pending.some((record) => serviceIsCustom(overrides?.[record.id]));

  const allow = async () => {
    setBusy(true);
    try {
      const granted = await requestReminderPermission();
      setAllowed(granted);
      if (granted) haptics.success();
    } catch (error) {
      Alert.alert('Could not turn on reminders', errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const chooseDay = (day: number) => {
    if (!ready) return;
    haptics.select();
    const next = toggleWarrantyLead(leads, day);
    setWarrantyReminderLeads(db, asset.id, next).catch((error: unknown) => {
      Alert.alert('Could not save the reminder', errorMessage(error));
    });
  };

  const reset = () => {
    if (!ready) return;
    haptics.select();
    const jobs = [setWarrantyReminderLeads(db, asset.id, undefined)];
    for (const record of pending) {
      if (!serviceIsCustom(overrides?.[record.id])) continue;
      jobs.push(
        updateReminderOverride(db, record.id, (current) =>
          current?.snoozeUntil === undefined ? undefined : { snoozeUntil: current.snoozeUntil }
        )
      );
    }
    Promise.all(jobs).catch((error: unknown) => {
      Alert.alert('Could not reset the reminders', errorMessage(error));
    });
  };

  return (
    <BottomSheet visible={visible} title="Reminders" onClose={onClose}>
      <Text style={[styles.hint, { color: colors.textSecondary }]}>
        Regista sets these alerts on this phone for you, at {formatTimeLabel((schedule ?? DEFAULT_SCHEDULE).defaultTime)} unless you change it, and keeps them in step when dates change. They are local notifications, so they work offline.
      </Text>
      {reminderRows(asset, todayIso(), schedule ?? DEFAULT_SCHEDULE, leads).map((row) => (
        <InfoRow key={row.label} label={row.label} value={row.value} />
      ))}
      <View style={styles.days}>
        {WARRANTY_DAY_CHOICES.map((day) => {
          const selected = leads.includes(day);
          const locked = selected && leads.length === 1;
          return (
            <Pressable
              key={day}
              accessibilityRole="checkbox"
              accessibilityLabel={`${day} ${day === 1 ? 'day' : 'days'} before the warranty ends`}
              accessibilityState={{ checked: selected, disabled: !ready || locked }}
              android_ripple={ripple}
              disabled={!ready || locked}
              onPress={() => chooseDay(day)}
              style={[
                styles.day,
                { borderColor: selected ? colors.inverse : colors.border },
                selected && { backgroundColor: colors.inverse },
                (!ready || locked) && selected && styles.locked,
              ]}>
              <Text style={[styles.dayLabel, { color: selected ? colors.onInverse : colors.textSecondary }]}>
                {day === 1 ? '1 day' : `${day} days`}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {custom ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Use my default schedule"
          android_ripple={ripple}
          disabled={!ready}
          onPress={reset}
          style={styles.reset}>
          <Text style={[styles.resetLabel, { color: colors.accent }]}>Use my default schedule</Text>
        </Pressable>
      ) : (
        <Text style={[styles.note, { color: colors.textMuted }]}>These reminders follow your default schedule.</Text>
      )}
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
  days: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two, marginTop: Spacing.two },
  day: { minHeight: 44, paddingHorizontal: 14, justifyContent: 'center', borderRadius: Radius.pill, borderWidth: 1 },
  dayLabel: { fontSize: 13, fontWeight: '600' },
  locked: { opacity: 0.7 },
  note: { fontSize: 13, marginTop: Spacing.two },
  reset: { minHeight: 44, justifyContent: 'center', marginTop: Spacing.two },
  resetLabel: { fontSize: 15, fontWeight: '600' },
});
