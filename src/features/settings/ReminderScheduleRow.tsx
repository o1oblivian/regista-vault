import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { Alert, StyleSheet } from 'react-native';

import { PrimaryButton } from '@/components/PrimaryButton';
import { SettingRow } from '@/components/SettingRow';
import { Spacing } from '@/core/theme';
import { useReminderSchedule, useRemindersEnabled } from '@/db/hooks';
import { setReminderSchedule } from '@/db/repositories/reminderSettings';
import { cloneSchedule, summarizeOffsets, type ReminderSchedule } from '@/domain/reminders/reminderSchedule';
import { selectedReminderDays } from '@/features/reminders/components/DayChips';
import { ReminderScheduleEditor } from '@/features/reminders/components/ReminderScheduleEditor';
import { areRemindersSupported } from '@/features/reminders/notificationsModule';
import { errorMessage } from '@/lib/errorMessage';

import { useSettingsPanel } from './SettingsAccordion';

/** Days and the one time, held until Save. Mounted only while the row is open. */
function ScheduleEditor({ stored }: { stored: ReminderSchedule }) {
  const db = useSQLiteContext();
  const [draft, setDraft] = useState(() => cloneSchedule(stored));
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    try {
      await setReminderSchedule(db, {
        ...draft,
        offsets: selectedReminderDays(draft.offsets),
        stageTimes: {},
      });
    } catch (error) {
      Alert.alert('Could not save the reminder schedule', errorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <ReminderScheduleEditor draft={draft} onChange={setDraft} />
      <PrimaryButton label="Save" onPress={() => void save()} loading={saving} style={styles.save} />
    </>
  );
}

/** Which days a service reminder arrives, and the one time those days use. */
export function ReminderScheduleRow() {
  const { data: stored } = useReminderSchedule();
  const { data: enabled } = useRemindersEnabled();
  const panel = useSettingsPanel('reminder-schedule');

  if (!areRemindersSupported() || !enabled || !stored) return null;

  return (
    <SettingRow
      icon={{ ios: 'calendar.badge.clock', android: 'edit_calendar' }}
      title="Reminder schedule"
      value={summarizeOffsets(stored.offsets)}
      expanded={panel.expanded}
      onPress={panel.toggle}>
      {panel.expanded ? <ScheduleEditor key={JSON.stringify(stored)} stored={stored} /> : null}
    </SettingRow>
  );
}

const styles = StyleSheet.create({
  save: { marginTop: Spacing.two },
});
