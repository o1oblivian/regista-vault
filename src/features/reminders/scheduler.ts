import { isRunningInExpoGo } from 'expo';
import Storage from 'expo-sqlite/kv-store';
import { Platform } from 'react-native';

import { withTimeout } from '@/lib/with-timeout';

import { getBackgroundNotifications, getNotifications } from './notificationsModule';
import type { PlannedReminder } from './reminderPlan';
import { isManagedId, ledgerOf, parseLedger, reconcile, type ScheduleLedger } from './reminderLedger';
import type { CategorySpec } from './reminderActions';

const CHANNEL_ID = 'reminders';
/** Where the record of scheduled notification ids is kept. It is read and written without the database. */
const LEDGER_KEY = 'regista.reminders.scheduled';

type Notifications = NonNullable<ReturnType<typeof getNotifications>>;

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

async function ensureAndroidChannel(Notifications: Notifications): Promise<void> {
  if (Platform.OS !== 'android' || channelReady) return;
  // Expo Go's channel manager is null and the call throws a NullPointerException. Reminders still
  // schedule on the fallback channel when this stays unset.
  if (isRunningInExpoGo()) return;
  try {
    await withTimeout(
      () =>
        Notifications.setNotificationChannelAsync(CHANNEL_ID, {
          name: 'Warranty and service reminders',
          importance: Notifications.AndroidImportance.DEFAULT,
        }),
      'notifications.channel'
    );
    channelReady = true;
  } catch (error) {
    // Expo Go rejects this call with a NullPointerException. Scheduling still works on its fallback channel.
    console.warn('Could not create the reminder channel', error);
  }
}

function reminderTrigger(
  Notifications: Notifications,
  trigger: { type: string; date?: Date; seconds?: number }
): { type: string; date?: Date; seconds?: number; channelId?: string } {
  return channelReady ? { ...trigger, channelId: CHANNEL_ID } : trigger;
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

// ------------------------------------------------------------------------------------- the saved record

function readLedger(): ScheduleLedger {
  try {
    return parseLedger(Storage.getItemSync(LEDGER_KEY));
  } catch {
    return {};
  }
}

function writeLedger(ledger: ScheduleLedger): void {
  try {
    Storage.setItemSync(LEDGER_KEY, JSON.stringify(ledger));
  } catch (error) {
    // Losing the record only means the next run schedules everything again.
    console.warn('Could not save the reminder record', error);
  }
}

/** The ids this phone was last told to deliver, for display and for tests of the live app. */
export function scheduledReminderIds(): string[] {
  return Object.keys(readLedger());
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
    console.log('Reminder buttons will open the app in this build', error);
  }
  return backgroundActionsReady;
}

async function ensureCategory(Notifications: Notifications, category: CategorySpec): Promise<boolean> {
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
    console.log('Could not register reminder buttons', error);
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
async function pendingIds(Notifications: Notifications): Promise<string[] | undefined> {
  try {
    const pending = await withTimeout(() => Notifications.getAllScheduledNotificationsAsync(), 'notifications.pending');
    return pending.map((request) => request.identifier).filter(isManagedId);
  } catch {
    return undefined;
  }
}

async function scheduleOne(Notifications: Notifications, reminder: PlannedReminder): Promise<void> {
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
        trigger: reminderTrigger(Notifications, {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: reminder.fireAt,
        }),
      }),
    `notifications.schedule:${reminder.id}`
  );
}

async function applyNow(plan: readonly PlannedReminder[]): Promise<void> {
  const Notifications = getNotifications();
  if (!Notifications) return;
  await ensureAndroidChannel(Notifications);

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
      await scheduleOne(Notifications, reminder);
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
