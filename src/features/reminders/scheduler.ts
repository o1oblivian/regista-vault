import { isRunningInExpoGo } from 'expo';
import { Linking, Platform } from 'react-native';

import { keyValueStore } from '@/lib/keyValueStore';
import { withTimeout } from '@/lib/withTimeout';

import { reminderDelivery, type ReminderDelivery } from './exactAlarm';
import { notificationAccessAfterAsk, type NotificationPlatform } from './notificationAccess';
import { getBackgroundNotifications, getNotifications, type LocalNotifications } from './notificationsModule';
import type { CategorySpec } from './reminderActions';
import { isManagedId, ledgerOf, parseLedger, reconcile, type ScheduleLedger } from './reminderLedger';
import type { PlannedReminder } from './reminderPlan';

const CHANNEL_ID = 'reminders';
/** Where the record of scheduled notification ids is kept. It is read and written without the database. */
const LEDGER_KEY = 'regista.reminders.scheduled';

/** True once this install has a reminder channel. Expo Go's channel call crashes, and then the fallback channel is used. */
let channelReady = false;

/**
 * True once the system can hand button presses to a background task, so a button works with the app closed.
 * Until then buttons bring the app to the front so the press is never lost.
 */
let backgroundActionsReady = false;

/** Category ids registered this launch. A category is registered again each launch so a changed button list wins. */
const registeredCategories = new Set<string>();
const failedCategories = new Set<string>();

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

let preparingChannel: Promise<void> | null = null;

/**
 * Creates the Android reminder channel at high importance before any reminder is scheduled.
 * Safe to call on every launch. Expo Go has no channel manager, so it keeps the fallback channel.
 */
export function prepareAndroidReminderChannel(): Promise<void> {
  if (channelReady) return Promise.resolve();
  if (preparingChannel) return preparingChannel;
  preparingChannel = createAndroidReminderChannel().finally(() => {
    preparingChannel = null;
  });
  return preparingChannel;
}

async function createAndroidReminderChannel(): Promise<void> {
  if (Platform.OS !== 'android' || channelReady || isRunningInExpoGo()) return;
  const Notifications = getNotifications();
  if (!Notifications) return;
  try {
    await withTimeout(
      () =>
        Notifications.setNotificationChannelAsync(CHANNEL_ID, {
          name: 'Warranty and service reminders',
          importance: Notifications.AndroidImportance.HIGH,
        }),
      'notifications.channel'
    );
    channelReady = true;
  } catch (error) {
    // A missing channel manager must not stop the reminder from being scheduled.
    console.warn('Could not create the reminder channel', error);
  }
}

/** Exact when the phone allows it. Otherwise the system picks the closest time it will still deliver. */
async function androidDelivery(Notifications: LocalNotifications): Promise<ReminderDelivery | undefined> {
  if (Platform.OS !== 'android') return undefined;
  if (!Notifications.getExactAlarmPermissionsAsync) return reminderDelivery(false);
  try {
    const permission = await Notifications.getExactAlarmPermissionsAsync();
    return reminderDelivery(permission.granted);
  } catch (error) {
    console.warn('Exact alarms are unavailable. Reminders will use the best available time.', error);
    return reminderDelivery(false);
  }
}

function reminderTrigger(
  trigger: { type: string; date?: Date; seconds?: number },
  delivery: ReminderDelivery | undefined
): { type: string; date?: Date; seconds?: number; channelId?: string; delivery?: ReminderDelivery } {
  return {
    ...trigger,
    ...(channelReady ? { channelId: CHANNEL_ID } : {}),
    ...(delivery ? { delivery } : {}),
  };
}

function isGranted(Notifications: LocalNotifications, settings: Awaited<ReturnType<LocalNotifications['getPermissionsAsync']>>) {
  return settings.granted || settings.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL;
}

function notificationPlatform(): NotificationPlatform {
  if (Platform.OS === 'android') return 'android';
  if (Platform.OS === 'ios') return 'ios';
  return 'web';
}

/** Asks for permission if needed. Resolves true when reminders can be delivered; false if denied or unsupported. */
export async function requestReminderPermission(): Promise<boolean> {
  const Notifications = getNotifications();
  if (!Notifications) return false;

  await prepareAndroidReminderChannel();
  const current = await withTimeout(() => Notifications.getPermissionsAsync(), 'notifications.permission');
  if (isGranted(Notifications, current)) return true;
  // The system dialog waits on the user, so it is deliberately not wrapped in the 15s native timeout.
  const result = await Notifications.requestPermissionsAsync({
    ios: { allowAlert: true, allowBadge: false, allowSound: false },
  });
  return isGranted(Notifications, result);
}

/** The phone can already deliver a notification. Does not ask. */
export async function readNotificationGrant(): Promise<boolean> {
  const Notifications = getNotifications();
  if (!Notifications) return false;
  const current = await withTimeout(() => Notifications.getPermissionsAsync(), 'notifications.permission');
  return isGranted(Notifications, current);
}

/**
 * Asks the system for notification permission. When the dialog cannot be shown, or Android still says no,
 * opens the app's own notification settings. `settings` means that screen was opened and the answer is not in yet.
 */
export async function allowReminderNotifications(): Promise<'granted' | 'settings' | 'denied' | 'unavailable'> {
  const Notifications = getNotifications();
  if (!Notifications) return 'unavailable';

  await prepareAndroidReminderChannel();
  // The system dialog waits on the user, so it is deliberately not wrapped in the 15s native timeout.
  const result = await Notifications.requestPermissionsAsync({
    ios: { allowAlert: true, allowBadge: false, allowSound: false },
  });
  if (isGranted(Notifications, result)) return 'granted';
  if (notificationAccessAfterAsk({ granted: false, canAskAgain: result.canAskAgain, platform: notificationPlatform() }) === 'open-settings') {
    await Linking.openSettings();
    return 'settings';
  }
  return 'denied';
}

// ------------------------------------------------------------------------------------- the saved record

function readLedger(): ScheduleLedger {
  try {
    return parseLedger(keyValueStore.getItemSync(LEDGER_KEY));
  } catch {
    return {};
  }
}

function writeLedger(ledger: ScheduleLedger): void {
  try {
    keyValueStore.setItemSync(LEDGER_KEY, JSON.stringify(ledger));
  } catch (error) {
    // Losing the record only means the next run schedules everything again.
    console.warn('Could not save the reminder record', error);
  }
}

// ------------------------------------------------------------------------------------- buttons

/**
 * Turns on background handling of button presses where the system supports it (Android, in a build that has the
 * native part). Resolves to whether it is on. Safe to call every launch.
 */
export async function enableBackgroundActions(taskName: string): Promise<boolean> {
  if (backgroundActionsReady) return true;
  if (Platform.OS !== 'android') return false;
  const background = getBackgroundNotifications();
  if (!background) return false;
  try {
    await background.registerTaskAsync(taskName);
    backgroundActionsReady = true;
  } catch (error) {
    // Expo Go rejects this. Buttons then open the app, which still applies them.
    console.warn('Reminder buttons will open the app in this build', error);
  }
  return backgroundActionsReady;
}

async function ensureCategory(Notifications: LocalNotifications, category: CategorySpec): Promise<boolean> {
  if (registeredCategories.has(category.identifier)) return true;
  if (failedCategories.has(category.identifier)) return false;
  try {
    await withTimeout(
      () =>
        Notifications.setNotificationCategoryAsync(
          category.identifier,
          category.actions.map((action) => ({
            identifier: action.identifier,
            buttonTitle: action.title,
            options: {
              isDestructive: action.destructive,
              // A button that only needs the database can run without the app, once the system can do that.
              opensAppToForeground: action.needsApp || !backgroundActionsReady,
            },
          }))
        ),
      `notifications.category:${category.identifier}`
    );
    registeredCategories.add(category.identifier);
    return true;
  } catch (error) {
    // The notification still goes out, just without buttons.
    failedCategories.add(category.identifier);
    console.warn('Could not register reminder buttons', error);
    return false;
  }
}

// ------------------------------------------------------------------------------------- scheduling

/** One change at a time, so two quick changes never interleave their cancels and schedules. */
let queue: Promise<void> = Promise.resolve();

/** Clears every pending reminder and the record of them. Used when reminders are switched off. */
export function cancelAllReminders(): Promise<void> {
  const run = queue.then(async () => {
    const Notifications = getNotifications();
    if (!Notifications) return;
    await withTimeout(() => Notifications.cancelAllScheduledNotificationsAsync(), 'notifications.cancelAll');
    writeLedger({});
  });
  queue = run.catch(() => undefined);
  return run;
}

/** The reminder ids the system holds right now, or `undefined` when it cannot be asked. */
async function pendingIds(Notifications: LocalNotifications): Promise<string[] | undefined> {
  try {
    const pending = await withTimeout(() => Notifications.getAllScheduledNotificationsAsync(), 'notifications.pending');
    return pending.map((request) => request.identifier).filter(isManagedId);
  } catch {
    return undefined;
  }
}

async function scheduleOne(
  Notifications: LocalNotifications,
  reminder: PlannedReminder,
  delivery: ReminderDelivery | undefined
): Promise<void> {
  const hasButtons = reminder.category ? await ensureCategory(Notifications, reminder.category) : false;
  // JSON round trip drops `undefined` fields, which the native bridge does not accept.
  const data = JSON.parse(JSON.stringify({ assetId: reminder.assetId, ...reminder.data })) as Record<string, unknown>;

  await withTimeout(
    () =>
      Notifications.scheduleNotificationAsync({
        identifier: reminder.id,
        content: {
          title: reminder.title,
          body: reminder.body,
          data,
          ...(hasButtons && reminder.category ? { categoryIdentifier: reminder.category.identifier } : {}),
        },
        trigger: reminderTrigger(
          {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: reminder.fireAt,
          },
          delivery
        ),
      }),
    `notifications.schedule:${reminder.id}`
  );
}

async function applyNow(plan: readonly PlannedReminder[]): Promise<void> {
  const Notifications = getNotifications();
  if (!Notifications) return;
  await prepareAndroidReminderChannel();
  const delivery = await androidDelivery(Notifications);

  const ledger = readLedger();
  const device = await pendingIds(Notifications);
  const changes = reconcile(plan, ledger, device);

  const wanted = ledgerOf(plan);
  const next: ScheduleLedger = { ...ledger };
  try {
    for (const id of changes.cancel) {
      await withTimeout(() => Notifications.cancelScheduledNotificationAsync(id), `notifications.cancel:${id}`);
      delete next[id];
    }
    for (const reminder of changes.schedule) {
      // A changed reminder keeps its id, so the old one is cleared before the new one is set.
      await withTimeout(
        () => Notifications.cancelScheduledNotificationAsync(reminder.id),
        `notifications.cancel:${reminder.id}`
      );
      await scheduleOne(Notifications, reminder, delivery);
      next[reminder.id] = wanted[reminder.id];
    }
  } finally {
    // Whatever succeeded is recorded, so the next run only redoes what failed.
    writeLedger(next);
  }
}

/**
 * Makes the device's scheduled reminders exactly `plan`, touching only what differs: stale ones are cancelled,
 * new or changed ones are scheduled, and anything the system lost is put back. The saved record of ids is what
 * keeps this in step across launches. Calls queue up, so they never overlap.
 */
export function applyReminderPlan(plan: readonly PlannedReminder[]): Promise<void> {
  const run = queue.then(() => applyNow(plan));
  // A failure must not jam the queue for every later change.
  queue = run.catch(() => undefined);
  return run;
}
