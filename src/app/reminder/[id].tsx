import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useMemo } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HeaderTextButton } from '@/components/HeaderTextButton';
import { ThemedText } from '@/components/ThemedText';
import { ThemedView } from '@/components/ThemedView';
import { useRipple } from '@/components/useRipple';
import { Spacing, useTheme } from '@/core/theme';
import { useMaintenanceItem, useReminderOverrides, useReminderSchedule, useRemindersEnabled } from '@/db/hooks';
import { updateReminderOverride } from '@/db/repositories/reminderSettings';
import {
  DEFAULT_SCHEDULE,
  diffOverride,
  draftFromOverride,
  type ReminderSchedule,
} from '@/domain/reminders/reminderSchedule';
import { ReminderScheduleEditor } from '@/features/reminders/components/ReminderScheduleEditor';
import { useSavedDraft } from '@/features/reminders/useSavedDraft';
import { formatShortDate } from '@/lib/dates';
import { haptics } from '@/lib/haptics';

/**
 * The reminders for one service: which days, what time, which quick times. It starts from the owner's defaults and
 * saves only what differs, so changing the defaults later still reaches every service that has not been touched.
 * "Custom time…" on a reminder opens here with the last stage's time ready to set.
 */
export default function ReminderTimesScreen() {
  const db = useSQLiteContext();
  const colors = useTheme();
  const ripple = useRipple();
  const insets = useSafeAreaInsets();
  const { id, focus } = useLocalSearchParams<{ id: string; focus?: string }>();
  const { data: item, isLoading } = useMaintenanceItem(id);
  const { data: global } = useReminderSchedule();
  const { data: overrides } = useReminderOverrides();
  const { data: enabled } = useRemindersEnabled();

  const base = global ?? DEFAULT_SCHEDULE;
  const override = overrides?.[id];
  const stored = useMemo(() => (overrides ? draftFromOverride(base, override) : undefined), [overrides, base, override]);

  const save = useCallback(
    (next: ReminderSchedule) => updateReminderOverride(db, id, (current) => diffOverride(base, next, current)),
    [db, id, base]
  );
  const [draft, change] = useSavedDraft(stored, save);

  const resetToDefaults = () => {
    haptics.select();
    // A snooze that is still waiting stays; only the owner's changes to the schedule go.
    void updateReminderOverride(db, id, (current) =>
      current?.snoozeUntil === undefined ? undefined : { snoozeUntil: current.snoozeUntil }
    );
  };

  const isOwn = Boolean(override && (override.offsets || override.defaultTime || override.stageTimes || override.quickTimes));
  const isWaiting = item !== null && item !== undefined && !item.completedDate;

  return (
    <ThemedView style={styles.screen}>
      <Stack.Screen
        options={{ title: 'Reminder times', headerLeft: () => <HeaderTextButton label="Done" onPress={router.back} /> }}
      />
      {isLoading || !draft ? (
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
          <ReminderScheduleEditor
            draft={draft}
            onChange={change}
            focusOffset={focus === undefined ? undefined : draft.offsets[draft.offsets.length - 1]}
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
  reset: { minHeight: 44, justifyContent: 'center', marginTop: Spacing.two },
  resetLabel: { fontSize: 15, fontWeight: '600' },
});
