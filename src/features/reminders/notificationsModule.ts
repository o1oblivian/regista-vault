import { optionalModule } from '@/lib/optionalModule';

/**
 * The local-notification calls Regista uses. The package entry also loads push registration, and that
 * throws in Expo Go, which used to hide the Settings switch. These files schedule on-device reminders only.
 */
export interface LocalNotifications {
  setNotificationHandler: (handler: {
    handleNotification: () => Promise<{
      shouldPlaySound: boolean;
      shouldSetBadge: boolean;
      shouldShowBanner: boolean;
      shouldShowList: boolean;
    }>;
  }) => void;
  setNotificationChannelAsync: (id: string, channel: { name: string; importance: number }) => Promise<unknown>;
  getPermissionsAsync: () => Promise<{ granted: boolean; ios?: { status?: number } }>;
  requestPermissionsAsync: (options?: {
    ios?: { allowAlert?: boolean; allowBadge?: boolean; allowSound?: boolean };
  }) => Promise<{ granted: boolean; ios?: { status?: number } }>;
  cancelAllScheduledNotificationsAsync: () => Promise<void>;
  scheduleNotificationAsync: (request: {
    identifier?: string;
    content: { title: string; body: string; data?: Record<string, unknown>; sound?: boolean; priority?: string };
    /** `null` delivers now. A trigger with only `channelId` delivers now on that Android channel. */
    trigger: { type?: string; date?: Date; seconds?: number; channelId?: string } | null;
  }) => Promise<string>;
  addNotificationResponseReceivedListener: (
    listener: (response: {
      notification: { request: { content: { data?: Record<string, unknown> } } };
    }) => void
  ) => { remove: () => void };
  AndroidImportance: { DEFAULT: number; HIGH: number };
  IosAuthorizationStatus: { PROVISIONAL: number };
  SchedulableTriggerInputTypes: { DATE: string; TIME_INTERVAL: string };
}

export const getNotifications = optionalModule((): LocalNotifications => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const schedule = require('expo-notifications/build/scheduleNotificationAsync') as Pick<
    LocalNotifications,
    'scheduleNotificationAsync'
  >;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const cancel = require('expo-notifications/build/cancelAllScheduledNotificationsAsync') as Pick<
    LocalNotifications,
    'cancelAllScheduledNotificationsAsync'
  >;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const permissions = require('expo-notifications/build/NotificationPermissions') as Pick<
    LocalNotifications,
    'getPermissionsAsync' | 'requestPermissionsAsync'
  >;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const handler = require('expo-notifications/build/NotificationsHandler') as Pick<
    LocalNotifications,
    'setNotificationHandler'
  >;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const channel = require('expo-notifications/build/setNotificationChannelAsync') as Pick<
    LocalNotifications,
    'setNotificationChannelAsync'
  >;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const emitter = require('expo-notifications/build/NotificationsEmitter') as Pick<
    LocalNotifications,
    'addNotificationResponseReceivedListener'
  >;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const types = require('expo-notifications/build/Notifications.types') as Pick<
    LocalNotifications,
    'SchedulableTriggerInputTypes'
  >;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const channelTypes = require('expo-notifications/build/NotificationChannelManager.types') as Pick<
    LocalNotifications,
    'AndroidImportance'
  >;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const permissionTypes = require('expo-notifications/build/NotificationPermissions.types') as Pick<
    LocalNotifications,
    'IosAuthorizationStatus'
  >;

  return {
    ...schedule,
    ...cancel,
    ...permissions,
    ...handler,
    ...channel,
    ...emitter,
    ...types,
    ...channelTypes,
    ...permissionTypes,
  };
});

export function areRemindersSupported(): boolean {
  return getNotifications() !== null;
}
