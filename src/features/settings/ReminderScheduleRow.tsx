import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, StyleSheet } from 'react-native';

import { PrimaryButton } from '@/components/PrimaryButton';
import { SETTING_ROW_INDENT, SettingRow } from '@/components/SettingRow';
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
  const { t } = useTranslation();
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
      Alert.alert(t('settings.reminderCouldNotSave'), errorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <ReminderScheduleEditor draft={draft} onChange={setDraft} style={styles.editor} />
      <PrimaryButton label={t('common.save')} onPress={() => void save()} loading={saving} style={styles.save} />
    </>
  );
}

/** Which days a service reminder arrives, and the one time those days use. */
export function ReminderScheduleRow() {
  const { t } = useTranslation();
  const { data: stored } = useReminderSchedule();
  const { data: enabled } = useRemindersEnabled();
  const panel = useSettingsPanel('reminder-schedule');
  const translate = t as unknown as (key: string, options?: Record<string, string | number>) => string;

  if (!areRemindersSupported() || !enabled || !stored) return null;

  return (
    <SettingRow
      icon={{ ios: 'calendar.badge.clock', android: 'edit_calendar' }}
      title={t('settings.reminderSchedule')}
      value={summarizeOffsets(stored.offsets, translate)}
      expanded={panel.expanded}
      onPress={panel.toggle}>
      {panel.expanded ? <ScheduleEditor key={JSON.stringify(stored)} stored={stored} /> : null}
    </SettingRow>
  );
}

const styles = StyleSheet.create({
  editor: { marginLeft: -SETTING_ROW_INDENT },
  save: { marginTop: Spacing.two },
});
