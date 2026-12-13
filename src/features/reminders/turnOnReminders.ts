import type { SQLiteDatabase } from 'expo-sqlite';

import { getRemindersEnabled, setRemindersEnabled } from '@/db/repositories/preferences';

import { areRemindersSupported } from './notificationsModule';
import { ensureRemindersOn, type ReminderReadiness } from './reminderReadiness';
import { requestReminderPermission } from './scheduler';

/**
 * Makes sure a service date saved on this phone can raise a notification: asks the system for permission when it has
 * not been given, and switches Warranty and service reminders on when they were off. The schedule itself needs
 * nothing more, since it is rebuilt from the saved dates whenever they change.
 */
export function turnOnReminders(db: SQLiteDatabase): Promise<ReminderReadiness> {
  return ensureRemindersOn({
    supported: areRemindersSupported,
    requestPermission: requestReminderPermission,
    isEnabled: () => getRemindersEnabled(db),
    enable: () => setRemindersEnabled(db, true),
  });
}
