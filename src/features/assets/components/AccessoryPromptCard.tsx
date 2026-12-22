import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { Alert, Platform, StyleSheet, Text, View } from 'react-native';

import { PrimaryButton } from '@/components/PrimaryButton';
import { HEADING_FONT, LABEL_FONT, Spacing, useTheme } from '@/core/theme';
import { useReminderSchedule } from '@/db/hooks';
import { markAccessoryAsked, setAccessoryNudge } from '@/db/repositories/preferences';
import { DEFAULT_SCHEDULE, stageFireAt } from '@/domain/reminders/reminderSchedule';
import { areRemindersSupported } from '@/features/reminders/notificationsModule';
import { turnOnReminders } from '@/features/reminders/turnOnReminders';
import { addDaysIso, todayIso } from '@/lib/dates';
import { errorMessage } from '@/lib/errorMessage';
import { haptics } from '@/lib/haptics';
import type { Asset } from '@/types/asset';

/** Optional card after a save: add an accessory bought with this item, or be reminded tomorrow. */
export function AccessoryPromptCard({ asset, onAnswered }: { asset: Asset; onAnswered: () => void }) {
  const db = useSQLiteContext();
  const colors = useTheme();
  const { data: schedule } = useReminderSchedule();
  const [busy, setBusy] = useState(false);
  const store = asset.store?.trim() ?? '';

  const answer = async () => {
    await markAccessoryAsked(db, asset.id);
    onAnswered();
  };

  const addAccessory = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await answer();
      router.push({
        pathname: '/asset/new',
        params: { purchaseDate: asset.purchaseDate, store },
      });
    } catch (error) {
      haptics.error();
      Alert.alert('Could not continue', errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const remindTomorrow = async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (areRemindersSupported()) {
        const readiness = await turnOnReminders(db);
        if (readiness === 'denied') {
          Alert.alert('Notifications are off', 'Allow notifications for Regista in your phone settings to get this reminder.');
          return;
        }
      }
      const fireAt = stageFireAt(addDaysIso(todayIso(), 1), 0, (schedule ?? DEFAULT_SCHEDULE).defaultTime).toISOString();
      await setAccessoryNudge(db, {
        assetId: asset.id,
        fireAt,
        store,
        purchaseDate: asset.purchaseDate,
      });
      await answer();
      haptics.success();
    } catch (error) {
      haptics.error();
      Alert.alert('Could not set the reminder', errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const skip = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await answer();
    } catch (error) {
      Alert.alert('Could not save that', errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={[styles.card, { borderColor: colors.border }]}>
      <Text style={[styles.step, { color: colors.textMuted }]}>Optional</Text>
      <Text style={[styles.title, { color: colors.text }]}>Bought an accessory with this?</Text>
      <Text style={[styles.note, { color: colors.textSecondary }]}>
        Add a case, charger or other extra from the same purchase. The date and the store are filled in for you.
      </Text>
      <PrimaryButton label="Add an accessory" onPress={() => void addAccessory()} loading={busy} />
      {areRemindersSupported() && Platform.OS !== 'web' ? (
        <PrimaryButton label="Remind me tomorrow" variant="secondary" onPress={() => void remindTomorrow()} disabled={busy} />
      ) : null}
      <PrimaryButton label="Not now" variant="secondary" onPress={() => void skip()} disabled={busy} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: StyleSheet.hairlineWidth, padding: Spacing.three, gap: Spacing.three },
  step: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1.8, textTransform: 'uppercase' },
  title: { fontFamily: HEADING_FONT, fontSize: 18, lineHeight: 24 },
  note: { fontSize: 13, lineHeight: 19 },
});
