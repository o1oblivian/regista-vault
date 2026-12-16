import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useRef, useState } from 'react';
import { Alert, AppState, Pressable, StyleSheet, Text, View } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { PrimaryButton } from '@/components/PrimaryButton';
import { useRipple } from '@/components/useRipple';
import { Control, LABEL_FONT, Spacing, useTheme } from '@/core/theme';
import { useAssetMaintenance, useReminderOverrides, useReminderSchedule, useWarrantyReminderLeads } from '@/db/hooks';
import { setRemindersEnabled } from '@/db/repositories/preferences';
import { setWarrantyReminderLeads, updateReminderOverride } from '@/db/repositories/reminderSettings';
import { CALIBRATION_TITLE, INSPECTION_TITLE } from '@/domain/assets/workRecord';
import { DEFAULT_SCHEDULE, DEFAULT_TIME, formatTimeLabel, normalizeTime, type ItemReminderOverride } from '@/domain/reminders/reminderSchedule';
import {
  WARRANTY_DAY_CHOICES,
  isStandardWarrantyLeads,
  toggleWarrantyLead,
  warrantyLeadsFor,
} from '@/domain/reminders/warrantyReminders';
import { DayChips } from '@/features/reminders/components/DayChips';
import { NextServiceSetup } from '@/features/reminders/components/NextServiceSetup';
import { allowReminderNotifications, readNotificationGrant } from '@/features/reminders/scheduler';
import { formatShortDate } from '@/lib/dates';
import { errorMessage } from '@/lib/errorMessage';
import { haptics } from '@/lib/haptics';
import type { Asset } from '@/types/asset';

function serviceIsCustom(override: ItemReminderOverride | undefined): boolean {
  return Boolean(override && (override.offsets || override.defaultTime || override.stageTimes || override.quickTimes));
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
  const [asked, setAsked] = useState(false);
  const [busy, setBusy] = useState(false);
  const sentToSettings = useRef(false);

  const ready = warrantySaved !== undefined && overrides !== undefined;
  const leads = warrantyLeadsFor(warrantySaved, asset.id);
  const pending = (records ?? []).filter((record) => !record.completedDate);
  const compliance =
    asset.recordClass === 'work'
      ? pending.filter((record) => record.title === CALIBRATION_TITLE || record.title === INSPECTION_TITLE)
      : [];
  const custom = !isStandardWarrantyLeads(leads) || pending.some((record) => serviceIsCustom(overrides?.[record.id]));

  useEffect(() => {
    if (!visible) return;
    let alive = true;
    const refresh = () => {
      void readNotificationGrant()
        .then(async (granted) => {
          if (!alive) return;
          if (granted && sentToSettings.current) {
            sentToSettings.current = false;
            await setRemindersEnabled(db, true);
            if (!alive) return;
            setAllowed(true);
            haptics.success();
            return;
          }
          setAllowed(granted);
        })
        .catch(() => {
          if (alive) setAllowed(false);
        });
    };
    refresh();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => {
      alive = false;
      subscription.remove();
    };
  }, [db, visible]);

  const allow = async () => {
    setBusy(true);
    try {
      const outcome = await allowReminderNotifications();
      if (outcome === 'granted') {
        await setRemindersEnabled(db, true);
        setAllowed(true);
        haptics.success();
      } else {
        if (outcome === 'settings') sentToSettings.current = true;
        setAsked(true);
        setAllowed(false);
      }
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
      {compliance.map((record) => (
        <Text key={record.id} style={[styles.hint, { color: colors.textSecondary }]}>
          {record.title === CALIBRATION_TITLE ? 'Calibration' : 'Safety inspection'} due {formatShortDate(record.dueDate)}
          {normalizeTime(record.dueTime) ? ` at ${formatTimeLabel(record.dueTime ?? '')}` : ''}. Set the interval on the item.
        </Text>
      ))}
      <NextServiceSetup
        key={visible ? 'open' : 'shut'}
        assetId={asset.id}
        date={asset.nextServiceDate ?? ''}
        time={asset.nextServiceTime ?? DEFAULT_TIME}
        schedule={schedule ?? DEFAULT_SCHEDULE}
        when={
          <View style={styles.warranty}>
            <Text style={[styles.section, { color: colors.textSecondary }]}>Before the warranty ends</Text>
            <DayChips days={WARRANTY_DAY_CHOICES} selected={leads} onToggle={chooseDay} disabled={!ready} />
          </View>
        }
      />
      {allowed === false ? (
        <>
          {asked ? (
            <Text style={[styles.hint, { color: colors.danger }]}>
              Notifications are off for Regista, so no alert can be delivered.
            </Text>
          ) : null}
          <PrimaryButton label="Allow notifications" onPress={() => void allow()} loading={busy} />
        </>
      ) : null}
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
      ) : null}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  hint: { fontSize: 14, lineHeight: 20, marginBottom: Spacing.one },
  warranty: { gap: Spacing.two },
  section: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1.2, textTransform: 'uppercase' },
  reset: { height: Control.chip, justifyContent: 'center' },
  resetLabel: { fontSize: 15, fontWeight: '600' },
});
