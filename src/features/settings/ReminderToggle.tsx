import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { Alert, Linking } from 'react-native';

import { SettingRow } from '@/components/SettingRow';
import { useRemindersEnabled } from '@/db/hooks';
import { setRemindersEnabled } from '@/db/repositories/preferences';
import { useReminderPlan } from '@/features/reminders/useReminderPlan';
import { areRemindersSupported } from '@/features/reminders/notificationsModule';
import { requestReminderPermission, sendTestReminder } from '@/features/reminders/scheduler';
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
      Alert.alert('Could not save', error instanceof Error ? error.message : String(error));
    } finally {
      setIsBusy(false);
    }
  };

  // A switch that cannot work (Expo Go has no notifications) is hidden rather than shown disabled.
  if (!isSupported) return null;

  const caption = isOn
    ? `${plan.length} ${plan.length === 1 ? 'reminder' : 'reminders'} scheduled on this device.`
    : 'A nudge 2 weeks and 3 days before a warranty ends, and before each service is due. Nothing leaves this device.';

  const test = async () => {
    try {
      await sendTestReminder(5);
      Alert.alert('Test reminder sent', 'It arrives in about 5 seconds. Leave the app open or lock the phone.');
    } catch (error) {
      Alert.alert('Could not send a test', error instanceof Error ? error.message : String(error));
    }
  };

  return (
    <>
      <SettingRow
        icon={{ ios: 'bell', android: 'notifications' }}
        title="Warranty and service reminders"
        subtitle={caption}
        switchValue={isSupported && (isOn ?? false)}
        onSwitch={change}
        switchDisabled={!isSupported || isOn === undefined || isBusy}
      />
      {isOn ? (
        <SettingRow
          icon={{ ios: 'bell.badge', android: 'notifications_active' }}
          title="Send a test reminder"
          subtitle="Check that reminders reach this phone."
          onPress={() => void test()}
        />
      ) : null}
    </>
  );
}