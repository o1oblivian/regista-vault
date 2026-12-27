import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Linking } from 'react-native';

import { SettingRow } from '@/components/SettingRow';
import { useRemindersEnabled } from '@/db/hooks';
import { setRemindersEnabled } from '@/db/repositories/preferences';
import { areRemindersSupported } from '@/features/reminders/notificationsModule';
import { requestReminderPermission } from '@/features/reminders/scheduler';
import { useReminderPlan } from '@/features/reminders/useReminderPlan';
import { errorMessage } from '@/lib/errorMessage';
import { haptics } from '@/lib/haptics';

/** Opt-in switch for warranty and service reminders. Turning it on asks the system for notification permission. */
export function ReminderToggle() {
  const { t } = useTranslation();
  const db = useSQLiteContext();
  const { data: isOn } = useRemindersEnabled();
  const plan = useReminderPlan();
  const [isBusy, setIsBusy] = useState(false);
  const isSupported = areRemindersSupported();

  const change = async (next: boolean) => {
    if (isBusy) return;
    setIsBusy(true);
    try {
      if (next && !(await requestReminderPermission())) {
        Alert.alert(t('settings.remindersAlertTitle'), t('settings.remindersAlertBody'), [
          { text: t('common.notNow'), style: 'cancel' },
          { text: t('settings.openSettings'), onPress: () => void Linking.openSettings() },
        ]);
        return;
      }
      await setRemindersEnabled(db, next);
      if (next) haptics.success();
    } catch (error) {
      Alert.alert(t('common.couldNotSave'), errorMessage(error));
    } finally {
      setIsBusy(false);
    }
  };

  // No native scheduler in this build, so there is nothing to turn on.
  if (!isSupported) return null;

  const caption = isOn ? t('settings.remindersCaption', { count: plan.length }) : t('settings.remindersOff');

  return (
    <SettingRow
      icon={{ ios: 'bell', android: 'notifications' }}
      title={t('settings.reminderToggleTitle')}
      subtitle={caption}
      switchValue={isSupported && (isOn ?? false)}
      onSwitch={change}
      switchDisabled={!isSupported || isOn === undefined || isBusy}
    />
  );
}