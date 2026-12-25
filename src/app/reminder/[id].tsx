import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HeaderTextButton } from '@/components/HeaderTextButton';
import { PrimaryButton } from '@/components/PrimaryButton';
import { ThemedText } from '@/components/ThemedText';
import { ThemedView } from '@/components/ThemedView';
import { useRipple } from '@/components/useRipple';
import { Control, Spacing, useTheme } from '@/core/theme';
import { useMaintenanceItem, useReminderOverrides, useReminderSchedule, useRemindersEnabled } from '@/db/hooks';
import { updateReminderOverride } from '@/db/repositories/reminderSettings';
import {
  DEFAULT_SCHEDULE,
  cloneSchedule,
  diffOverride,
  draftFromOverride,
  type ReminderSchedule,
} from '@/domain/reminders/reminderSchedule';
import { selectedReminderDays } from '@/features/reminders/components/DayChips';
import { ReminderScheduleEditor } from '@/features/reminders/components/ReminderScheduleEditor';
import { VaultItemGate } from '@/features/vault/components/VaultItemGate';
import { formatShortDate } from '@/lib/dates';
import { errorMessage } from '@/lib/errorMessage';
import { haptics } from '@/lib/haptics';

/** Days and the one time for this service, held until Save. */
function ServiceReminders({
  stored,
  onSave,
}: {
  stored: ReminderSchedule;
  onSave: (next: ReminderSchedule) => Promise<void>;
}) {
  const [draft, setDraft] = useState(() => cloneSchedule(stored));
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    try {
      await onSave({ ...draft, offsets: selectedReminderDays(draft.offsets), stageTimes: {} });
    } catch (error) {
      Alert.alert('Could not save the reminders', errorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <ReminderScheduleEditor draft={draft} onChange={setDraft} />
      <PrimaryButton label="Save" onPress={() => void save()} loading={saving} />
    </>
  );
}

/**
 * The reminders for one service: which days, and the one time they share. It starts from the owner's defaults and
 * saves only what differs, so changing the defaults later still reaches every service that has not been touched.
 */
function ReminderTimesScreen() {
  const db = useSQLiteContext();
  const colors = useTheme();
  const ripple = useRipple();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: item, isLoading } = useMaintenanceItem(id);
  const { data: global } = useReminderSchedule();
  const { data: overrides } = useReminderOverrides();
  const { data: enabled } = useRemindersEnabled();

  const base = global ?? DEFAULT_SCHEDULE;
  const override = overrides?.[id];
  const stored = overrides ? draftFromOverride(base, override) : undefined;

  const isOwn = Boolean(override && (override.offsets || override.defaultTime || override.stageTimes || override.quickTimes));
  const isWaiting = item !== null && item !== undefined && !item.completedDate;

  const resetToDefaults = () => {
    haptics.select();
    void updateReminderOverride(db, id, (current) =>
      current?.snoozeUntil === undefined ? undefined : { snoozeUntil: current.snoozeUntil }
    );
  };

  return (
    <ThemedView style={styles.screen}>
      <Stack.Screen
        options={{ title: 'Reminder times', headerLeft: () => <HeaderTextButton label="Done" onPress={router.back} /> }}
      />
      {isLoading || !stored ? (
        <ActivityIndicator style={styles.screen} />
      ) : !isWaiting ? (
        <ThemedText themeColor="textSecondary" style={styles.message}>
          This service is no longer pending, so it has no reminders.
        </ThemedText>
      ) : (
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: Spacing.five + insets.bottom }]}
          keyboardShouldPersistTaps="handled">
          <ThemedText type="subtitle">{item.assetName}</ThemedText>
          <ThemedText themeColor="textSecondary">
            {item.title}, due {formatShortDate(item.dueDate)}
          </ThemedText>
          {enabled === false ? (
            <Text style={[styles.warning, { color: colors.danger }]}>
              Reminders are off. Turn them on in Settings and these will start.
            </Text>
          ) : null}
          <ServiceReminders
            key={JSON.stringify(stored)}
            stored={stored}
            onSave={(next) => updateReminderOverride(db, id, (current) => diffOverride(base, next, current))}
          />
          {isOwn ? (
            <Pressable accessibilityRole="button" android_ripple={ripple} onPress={resetToDefaults} style={styles.reset}>
              <Text style={[styles.resetLabel, { color: colors.accent }]}>Use my default schedule</Text>
            </Pressable>
          ) : (
            <Text style={[styles.note, { color: colors.textMuted }]}>This service follows your default schedule.</Text>
          )}
        </ScrollView>
      )}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: Spacing.three, gap: Spacing.two },
  message: { padding: Spacing.four, textAlign: 'center' },
  warning: { fontSize: 14, lineHeight: 20 },
  note: { fontSize: 13, marginTop: Spacing.two },
  reset: { height: Control.chip, justifyContent: 'center', marginTop: Spacing.two },
  resetLabel: { fontSize: 15, fontWeight: '600' },
});

/** A Vault item asks for the unlock before any of the screen is built. */
export default function GatedReminderTimesScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <VaultItemGate edit subject="service" id={id}>
      <ReminderTimesScreen />
    </VaultItemGate>
  );
}
