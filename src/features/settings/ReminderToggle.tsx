import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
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
        Alert.alert('Notifications are off', 'Allow notifications for Regista in your phone settings to get reminders.', [
          { text: 'Not now', style: 'cancel' },
          { text: 'Open Settings', onPress: () => void Linking.openSettings() },
        ]);
        return;
      }
      await setRemindersEnabled(db, next);
      if (next) haptics.success();
    } catch (error) {
      Alert.alert('Could not save', errorMessage(error));
    } finally {
      setIsBusy(false);
    }
  };

  // No native scheduler in this build, so there is nothing to turn on.
  if (!isSupported) return null;

  const caption = isOn
    ? `${plan.length} ${plan.length === 1 ? 'reminder' : 'reminders'} scheduled on this device.`
    : 'A nudge before a warranty ends, and 7 days, 3 days and on the day a service is due. Nothing leaves this device.';

  return (
    <SettingRow
      icon={{ ios: 'bell', android: 'notifications' }}
      title="Warranty and service reminders"
      subtitle={caption}
      switchValue={isSupported && (isOn ?? false)}
      onSwitch={change}
      switchDisabled={!isSupported || isOn === undefined || isBusy}
    />
  );
}