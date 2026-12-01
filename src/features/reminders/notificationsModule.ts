import { optionalModule } from '@/lib/optionalModule';

/**
 * `expo-notifications`, or null when this build of the app (or Expo Go) does not include its native part.
 * Everything in the reminders feature goes through this, never a top-level import.
 */
export const getNotifications = optionalModule(
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  () => require('expo-notifications') as typeof import('expo-notifications')
);

export function areRemindersSupported(): boolean {
  return getNotifications() !== null;
}
