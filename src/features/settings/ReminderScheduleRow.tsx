import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { SettingRow } from '@/components/SettingRow';
import { Radius, Spacing, useTheme } from '@/core/theme';
import { useReminderSchedule, useRemindersEnabled } from '@/db/hooks';
import { setReminderSchedule } from '@/db/repositories/reminderSettings';
import { areRemindersSupported } from '@/features/reminders/notificationsModule';
import { ReminderScheduleEditor } from '@/features/reminders/components/ReminderScheduleEditor';
import {
  cloneSchedule,
  DEFAULT_SCHEDULE,
  summarizeOffsets,
  type ReminderSchedule,
} from '@/features/reminders/reminderSchedule';
import { useSavedDraft } from '@/features/reminders/useSavedDraft';
import { haptics } from '@/lib/haptics';

interface Preset {
  label: string;
  hint: string;
  offsets: number[];
  /** The standard cadence also resets times and quick times. */
  standard?: boolean;
}

/** One tap each. "7 · 3 · Day of" is the standard cadence and the one reminders start with. */
const PRESETS: readonly Preset[] = [
  { label: '7 · 3 · Day of', hint: 'A week ahead, then three days, then the day itself.', offsets: [7, 3, 0], standard: true },
  { label: '3 · Day of', hint: 'Three days ahead and the day itself.', offsets: [3, 0] },
  { label: 'Day of', hint: 'Only on the day it is due.', offsets: [0] },
];

function sameOffsets(a: readonly number[], b: readonly number[]): boolean {
  return a.length === b.length && a.every((value, index) => value === b[index]);
}

/**
 * How service reminders are spaced and when they arrive. The standard 7, 3 and day-of cadence is already on;
 * a preset switches it in one tap and "Customise" opens the days, times and quick-time buttons.
 */
export function ReminderScheduleRow() {
  const db = useSQLiteContext();
  const colors = useTheme();
  const { data: stored } = useReminderSchedule();
  const { data: enabled } = useRemindersEnabled();
  const save = useCallback((next: ReminderSchedule) => setReminderSchedule(db, next), [db]);
  const [draft, change] = useSavedDraft(stored, save);
  const [open, setOpen] = useState(false);
  const [customising, setCustomising] = useState(false);

  // The cadence only matters once reminders are on.
  if (!areRemindersSupported() || !enabled || !draft) return null;

  const activePreset = PRESETS.find((preset) => sameOffsets(preset.offsets, draft.offsets));

  return (
    <SettingRow
      icon={{ ios: 'calendar.badge.clock', android: 'edit_calendar' }}
      title="Reminder schedule"
      value={summarizeOffsets(draft.offsets)}
      expanded={open}
      onPress={() => setOpen((current) => !current)}>
      <View style={styles.presets} accessibilityRole="radiogroup">
        {PRESETS.map((preset) => {
          const selected = preset === activePreset;
          return (
            <Pressable
              key={preset.label}
              accessibilityRole="radio"
              accessibilityLabel={`${preset.label}. ${preset.hint}`}
              accessibilityState={{ selected }}
              onPress={() => {
                haptics.select();
                // The standard preset also puts the times and quick times back, so it is a true reset.
                change(preset.standard ? cloneSchedule(DEFAULT_SCHEDULE) : { ...draft, offsets: [...preset.offsets] });
              }}
              style={[
                styles.preset,
                { borderColor: selected ? colors.inverse : colors.border },
                selected && { backgroundColor: colors.inverse },
              ]}>
              <Text style={[styles.presetLabel, { color: selected ? colors.onInverse : colors.textSecondary }]}>{preset.label}</Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={[styles.hint, { color: colors.textSecondary }]}>
        {activePreset?.hint ?? 'A custom set of days.'} Reminders arrive at your default time, and each can be changed on its own service.
      </Text>

      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: customising }}
        onPress={() => setCustomising((current) => !current)}
        style={[styles.customise, { borderTopColor: colors.border }]}>
        <Text style={[styles.customiseLabel, { color: colors.text }]}>Customise</Text>
        <Text style={[styles.customiseHint, { color: colors.textMuted }]}>{customising ? 'Hide' : 'Days, times, quick times'}</Text>
      </Pressable>
      {customising ? <ReminderScheduleEditor draft={draft} onChange={change} allowStageReset /> : null}
    </SettingRow>
  );
}

const styles = StyleSheet.create({
  presets: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  preset: { minHeight: 40, paddingHorizontal: 14, justifyContent: 'center', borderRadius: Radius.pill, borderWidth: 1 },
  presetLabel: { fontSize: 13, fontWeight: '600' },
  hint: { fontSize: 13, lineHeight: 18 },
  customise: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  customiseLabel: { fontSize: 15, fontWeight: '600' },
  customiseHint: { fontSize: 13 },
});
