import { isRunningInExpoGo } from 'expo';
import { Platform } from 'react-native';

import { getNotifications } from '@/features/reminders/notificationsModule';
import { requestReminderPermission } from '@/features/reminders/scheduler';
import { withTimeout } from '@/lib/with-timeout';

import type { RecallAlert } from './recallAlerts';

/** Recall alerts get their own loud Android channel; reminders stay on the quiet default one. */
const CHANNEL_ID = 'recall-alerts';

let channelReady = false;

type Notifications = NonNullable<ReturnType<typeof getNotifications>>;

async function ensureChannel(Notifications: Notifications): Promise<void> {
  if (Platform.OS !== 'android' || channelReady) return;
  // Expo Go's channel manager is null. The alert still goes out on the fallback channel.
  if (isRunningInExpoGo()) return;
  try {
    await withTimeout(
      () =>
        Notifications.setNotificationChannelAsync(CHANNEL_ID, {
          name: 'Product recall alerts',
          importance: Notifications.AndroidImportance.HIGH,
        }),
      'notifications.recallChannel'
    );
    channelReady = true;
  } catch (error) {
    // Expo Go rejects this call. The notification then goes out on the fallback channel.
    console.log('Could not create the recall channel', error);
  }
}

/**
 * Shows each alert as a high-priority system notification right now.
 *
 * `prompt` lets the system permission dialog appear, which is only right while the app is open. A background run
 * passes false and simply reports "not delivered" when notifications are off, so the alert is tried again later.
 * Resolves true only when every alert was handed to the system. Never rejects.
 */
export async function deliverRecallAlerts(alerts: readonly RecallAlert[], options: { prompt: boolean }): Promise<boolean> {
  const Notifications = getNotifications();
  if (!Notifications || alerts.length === 0) return false;

  try {
    const settings = await withTimeout(() => Notifications.getPermissionsAsync(), 'notifications.permission');
    const granted = settings.granted || settings.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL;
    if (!granted && !(options.prompt && (await requestReminderPermission()))) return false;

    await ensureChannel(Notifications);
    for (const alert of alerts) {
      await withTimeout(
        () =>
          Notifications.scheduleNotificationAsync({
            identifier: alert.id,
            content: { title: alert.title, body: alert.body, data: alert.data, sound: true, priority: 'high' },
            trigger: channelReady ? { channelId: CHANNEL_ID } : null,
          }),
        `notifications.recall:${alert.id}`
      );
    }
    return true;
  } catch (error) {
    console.log('Could not show the recall alert', error);
    return false;
  }
}
