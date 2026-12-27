import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { LABEL_FONT, Spacing, useTheme } from '@/core/theme';
import type { ReminderSchedule } from '@/domain/reminders/reminderSchedule';

import { DayChips, REMINDER_DAY_CHOICES, selectedReminderDays } from './DayChips';
import { TimeField } from './TimeField';

interface ReminderScheduleEditorProps {
  /** The schedule being edited. One time covers every selected day. */
  draft: ReminderSchedule;
  onChange: (next: ReminderSchedule) => void;
  /** Date and repeat fields, between the days and the time. */
  middle?: ReactNode;
  style?: StyleProp<ViewStyle>;
}

function Heading({ children }: { children: string }) {
  const colors = useTheme();
  return <Text style={[styles.heading, { color: colors.textSecondary }]}>{children}</Text>;
}

/**
 * Days, then one time, for every reminder schedule. Per-day times and quick times are not edited here:
 * the one time is what every selected day uses.
 */
export function ReminderScheduleEditor({ draft, onChange, middle, style }: ReminderScheduleEditorProps) {
  const { t } = useTranslation();
  const selected = selectedReminderDays(draft.offsets);

  const apply = (offsets: number[], time: string) =>
    onChange({ ...draft, offsets, defaultTime: time, stageTimes: {} });

  const toggleDay = (day: number) => {
    const offsets = selected.includes(day) ? selected.filter((value) => value !== day) : [...selected, day].sort((a, b) => b - a);
    apply(offsets, draft.defaultTime);
  };

  return (
    <View style={[styles.root, style]}>
      <Heading>{t('settings.reminderDays')}</Heading>
      <DayChips days={REMINDER_DAY_CHOICES} selected={selected} onToggle={toggleDay} />
      {middle}
      <TimeField label={t('settings.reminderTime')} value={draft.defaultTime} onChange={(time) => apply(selected, time)} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: Spacing.two },
  heading: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1.2, textTransform: 'uppercase' },
});
