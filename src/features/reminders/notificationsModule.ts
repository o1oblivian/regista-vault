import { optionalModule } from '@/lib/optionalModule';

/** A button on a notification, as the system wants it. */
export interface NativeNotificationAction {
  identifier: string;
  buttonTitle: string;
  options?: { isDestructive?: boolean; opensAppToForeground?: boolean };
}

/** What the app is told when someone taps a notification or one of its buttons. */
export interface NativeNotificationResponse {
  actionIdentifier: string;
  notification: {
    date?: number;
    request: { identifier: string; content: { data?: Record<string, unknown> } };
  };
}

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
  setNotificationCategoryAsync: (identifier: string, actions: NativeNotificationAction[]) => Promise<unknown>;
  getPermissionsAsync: () => Promise<{ granted: boolean; ios?: { status?: number } }>;
  requestPermissionsAsync: (options?: {
    ios?: { allowAlert?: boolean; allowBadge?: boolean; allowSound?: boolean };
  }) => Promise<{ granted: boolean; ios?: { status?: number } }>;
  cancelAllScheduledNotificationsAsync: () => Promise<void>;
  cancelScheduledNotificationAsync: (identifier: string) => Promise<void>;
  getAllScheduledNotificationsAsync: () => Promise<{ identifier: string }[]>;
  scheduleNotificationAsync: (request: {
    identifier?: string;
    content: {
      title: string;
      body: string;
      data?: Record<string, unknown>;
      sound?: boolean;
      priority?: string;
      categoryIdentifier?: string;
    };
    /** `null` delivers now. A trigger with only `channelId` delivers now on that Android channel. */
    trigger: { type?: string; date?: Date; seconds?: number; channelId?: string } | null;
  }) => Promise<string>;
  addNotificationResponseReceivedListener: (
    listener: (response: NativeNotificationResponse) => void
  ) => { remove: () => void };
  getLastNotificationResponseAsync: () => Promise<NativeNotificationResponse | null>;
  clearLastNotificationResponseAsync: () => Promise<void>;
  DEFAULT_ACTION_IDENTIFIER: string;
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
  const cancelOne = require('expo-notifications/build/cancelScheduledNotificationAsync') as Pick<
    LocalNotifications,
    'cancelScheduledNotificationAsync'
  >;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const pending = require('expo-notifications/build/getAllScheduledNotificationsAsync') as Pick<
    LocalNotifications,
    'getAllScheduledNotificationsAsync'
  >;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const category = require('expo-notifications/build/setNotificationCategoryAsync') as Pick<
    LocalNotifications,
    'setNotificationCategoryAsync'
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
    | 'addNotificationResponseReceivedListener'
    | 'getLastNotificationResponseAsync'
    | 'clearLastNotificationResponseAsync'
    | 'DEFAULT_ACTION_IDENTIFIER'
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
    ...cancelOne,
    ...pending,
    ...category,
    ...permissions,
    ...handler,
    ...channel,
    ...emitter,
    ...types,
    ...channelTypes,
    ...permissionTypes,
  };
});

/**
 * Background handling of button presses. This part of the package needs a native piece Expo Go does not ship, so
 * it loads on its own: when it is missing, buttons simply bring the app to the front instead.
 */
export interface BackgroundNotifications {
  registerTaskAsync: (taskName: string) => Promise<unknown>;
}

export const getBackgroundNotifications = optionalModule((): BackgroundNotifications => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('expo-notifications/build/registerTaskAsync') as BackgroundNotifications;
});

export function areRemindersSupported(): boolean {
  return getNotifications() !== null;
}
