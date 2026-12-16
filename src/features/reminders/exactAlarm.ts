/** How a dated reminder is handed to Android's alarm clock. */
export type ReminderDelivery = 'alarmClock' | 'bestEffort';

/**
 * Exact alarms fire at the minute the owner chose. Android 14 and later withhold that permission until
 * the owner allows it, and a reminder must still be scheduled when they have not.
 */
export function reminderDelivery(exactAlarmsGranted: boolean): ReminderDelivery {
  return exactAlarmsGranted ? 'alarmClock' : 'bestEffort';
}
