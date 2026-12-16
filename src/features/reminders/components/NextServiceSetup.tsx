import { useSQLiteContext } from 'expo-sqlite';
import { useState, type ReactNode } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { PrimaryButton } from '@/components/PrimaryButton';
import { Spacing, useTheme } from '@/core/theme';
import { saveNextServiceSchedule } from '@/db/repositories/maintenance';
import { DEFAULT_TIME, normalizeTime, type ReminderSchedule } from '@/domain/reminders/reminderSchedule';
import { DateField } from '@/features/assets/form/components/DateField';
import { addDaysIso, daysBetweenIso, formatShortDate, isValidIsoDate, todayIso } from '@/lib/dates';
import { errorMessage } from '@/lib/errorMessage';
import { haptics } from '@/lib/haptics';

import { TimeField } from './TimeField';

function alertNote(date: string, schedule: ReminderSchedule): string | null {
  if (!isValidIsoDate(date) || schedule.offsets.length === 0) return null;
  const start = addDaysIso(date, -Math.max(...schedule.offsets));
  return daysBetweenIso(todayIso(), start) > 0 ? `Alerts from ${formatShortDate(start)}` : 'Alerts on the day';
}

/** Date and time for the next service. Nothing is written until Set. Remounted each time the sheet opens. */
export function NextServiceSetup({
  assetId,
  date,
  time,
  schedule,
  when,
}: {
  assetId: string;
  date: string;
  time: string;
  schedule: ReminderSchedule;
  /** Day chips and anything else the owner picks before the date. Rendered with the date, above the clock. */
  when?: ReactNode;
}) {
  const db = useSQLiteContext();
  const colors = useTheme();
  const [draftDate, setDraftDate] = useState(date);
  const [draftTime, setDraftTime] = useState(normalizeTime(time) ?? DEFAULT_TIME);
  const [dateError, setDateError] = useState<string | undefined>();
  const [saving, setSaving] = useState(false);
  const note = alertNote(draftDate, schedule);
  const clearing = isValidIsoDate(date) && !isValidIsoDate(draftDate);

  const persist = async (due: string | undefined, when: string | undefined) => {
    setSaving(true);
    try {
      await saveNextServiceSchedule(db, assetId, due, when);
      setDateError(undefined);
      haptics.success();
    } catch (error) {
      Alert.alert(due ? 'Could not save the next service' : 'Could not clear the next service', errorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const commit = () => {
    if (!isValidIsoDate(draftDate)) {
      if (!isValidIsoDate(date)) {
        setDateError('Choose a date.');
        return;
      }
      void persist(undefined, undefined);
      return;
    }
    void persist(draftDate, draftTime);
  };

  return (
    <>
      <View style={styles.when}>
        {when}
        <DateField
          label="Next service"
          value={draftDate}
          clearable
          error={dateError}
          onChange={(next) => {
            setDraftDate(next);
            if (next) setDateError(undefined);
          }}
        />
        {note ? <Text style={[styles.note, { color: colors.textMuted }]}>{note}</Text> : null}
      </View>
      <TimeField label="Next service time" value={draftTime} onChange={setDraftTime} />
      <PrimaryButton label={clearing ? 'Clear' : 'Set'} variant="ink" onPress={commit} loading={saving} />
    </>
  );
}

const styles = StyleSheet.create({
  when: { gap: Spacing.three },
  note: { fontSize: 13 },
});
