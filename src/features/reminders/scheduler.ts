import { Platform } from 'react-native';

import { withTimeout } from '@/lib/with-timeout';

import { getNotifications } from './notificationsModule';
import type { PlannedReminder } from './reminderPlan';

const CHANNEL_ID = 'reminders';

type Notifications = NonNullable<ReturnType<typeof getNotifications>>;

/** Show reminders as a banner even while the app is open. Call once at startup. No-op when unsupported. */
export function configureNotificationHandler(): void {
  const Notifications = getNotifications();
  if (!Notifications) return;
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldPlaySound: false,
        shouldSetBadge: false,
        shouldShowBanner: true,
        shouldShowList: true,
      }),
    });
  } catch {
    // A partly available native module must not stop the app from starting.
  }
}

async function ensureAndroidChannel(Notifications: Notifications): Promise<void> {
  if (Platform.OS !== 'android') return;
  await withTimeout(
    () =>
      Notifications.setNotificationChannelAsync(CHANNEL_ID, {
        name: 'Warranty and service reminders',
        importance: Notifications.AndroidImportance.DEFAULT,
      }),
    'notifications.channel'
  );
}

function isGranted(Notifications: Notifications, settings: Awaited<ReturnType<Notifications['getPermissionsAsync']>>) {
  return settings.granted || settings.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL;
}

/** Asks for permission if needed. Resolves true when reminders can be delivered; false if denied or unsupported. */
export async function requestReminderPermission(): Promise<boolean> {
  const Notifications = getNotifications();
  if (!Notifications) return false;

  await ensureAndroidChannel(Notifications);
  const current = await withTimeout(() => Notifications.getPermissionsAsync(), 'notifications.permission');
  if (isGranted(Notifications, current)) return true;
  // The system dialog waits on the user, so it is deliberately not wrapped in the 15s native timeout.
  const result = await Notifications.requestPermissionsAsync({
    ios: { allowAlert: true, allowBadge: false, allowSound: false },
  });
  return isGranted(Notifications, result);
}

export async function cancelAllReminders(): Promise<void> {
  const Notifications = getNotifications();
  if (!Notifications) return;
  await withTimeout(() => Notifications.cancelAllScheduledNotificationsAsync(), 'notifications.cancelAll');
}

/**
 * Makes the device's scheduled notifications exactly `plan`: everything pending is cleared, then the plan is
 * scheduled. Replacing the whole set keeps it correct however the data changed, with no per-item bookkeeping.
 */
export async function replaceScheduledReminders(plan: readonly PlannedReminder[]): Promise<void> {
  const Notifications = getNotifications();
  if (!Notifications) return;

  await ensureAndroidChannel(Notifications);
  await cancelAllReminders();

  for (const reminder of plan) {
    await withTimeout(
      () =>
        Notifications.scheduleNotificationAsync({
          identifier: reminder.id,
          content: { title: reminder.title, body: reminder.body, data: { assetId: reminder.assetId } },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: reminder.fireAt,
            channelId: CHANNEL_ID,
          },
        }),
      `notifications.schedule:${reminder.id}`
    );
  }
}

/** Schedules one notification a few seconds from now, so the owner can see reminders reach this phone. */
export async function sendTestReminder(seconds = 5): Promise<void> {
  const Notifications = getNotifications();
  if (!Notifications) throw new Error('This build of the app cannot show notifications.');

  await ensureAndroidChannel(Notifications);
  await withTimeout(
    () =>
      Notifications.scheduleNotificationAsync({
        content: { title: 'Regista reminders are working', body: 'This is how a warranty or service reminder will look.' },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds, channelId: CHANNEL_ID },
      }),
    'notifications.test'
  );
}
