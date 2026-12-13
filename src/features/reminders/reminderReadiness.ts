import {
  describeOffset,
  resolveSchedule,
  stageFireAt,
  timeForStage,
  type ReminderSchedule,
} from '@/domain/reminders/reminderSchedule';
import { formatShortDate } from '@/lib/dates';

/**
 * Whether a service date saved just now will actually raise a notification, and what to tell the owner about it.
 *
 * Reminders are opt-in: the schedule is rebuilt from the saved dates, but nothing reaches the phone until the owner
 * has allowed notifications and reminders are switched on. A screen that saves a service date has to make sure of
 * both, or say plainly why no alert will come. These are plain functions of what they are given, so they are tested
 * without a phone.
 */

export type ReminderReadiness =
  /** Allowed and already switched on. */
  | 'on'
  /** Allowed, and switched on just now because they were off. */
  | 'turned-on'
  /** The owner (or the phone) said no to notifications. */
  | 'denied'
  /** This build has no notification support, so the date is kept and nothing fires. */
  | 'unsupported'
  /** Something went wrong while asking. The date is still saved. */
  | 'failed';

export interface ReadinessDeps {
  supported: () => boolean;
  /** Asks the system for permission when it has not been given. True when notifications can be delivered. */
  requestPermission: () => Promise<boolean>;
  isEnabled: () => Promise<boolean>;
  enable: () => Promise<void>;
}

/** Makes sure reminders can reach this phone: asks for permission, then switches them on if they were off. */
export async function ensureRemindersOn(deps: ReadinessDeps): Promise<ReminderReadiness> {
  try {
    if (!deps.supported()) return 'unsupported';
    if (!(await deps.requestPermission())) return 'denied';
    if (await deps.isEnabled()) return 'on';
    await deps.enable();
    return 'turned-on';
  } catch {
    return 'failed';
  }
}

export interface UpcomingReminder {
  /** Days before the due date; 0 is the day itself. */
  offset: number;
  at: Date;
}

/** The reminders a service due on `due` still has ahead of it, soonest first. A stage whose moment has passed is gone. */
export function upcomingServiceReminders(due: string, schedule: ReminderSchedule, now: Date): UpcomingReminder[] {
  const resolved = resolveSchedule(schedule);
  return [...resolved.offsets]
    .sort((a, b) => b - a)
    .map((offset) => ({ offset, at: stageFireAt(due, offset, timeForStage(resolved, offset)) }))
    .filter((reminder) => reminder.at.getTime() > now.getTime());
}

/** "7 days before, 3 days before and on the day". Empty when there are no stages. */
export function reminderWhenText(offsets: readonly number[]): string {
  const parts = [...offsets].sort((a, b) => b - a).map((offset) => describeOffset(offset).toLowerCase());
  if (parts.length <= 1) return parts[0] ?? '';
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

/** The sentence shown after a service date is saved: when it is due, and whether and when the phone will say so. */
export function serviceReminderMessage(input: { due: string; schedule: ReminderSchedule; now: Date; readiness: ReminderReadiness }): string {
  const head = `First service due ${formatShortDate(input.due)}.`;
  switch (input.readiness) {
    case 'unsupported':
      return `${head} This version of the app cannot show notifications, so the date is saved but no alert will fire.`;
    case 'denied':
      return `${head} Notifications are off for Regista, so no alert will fire. Allow them in your phone settings, then save again.`;
    case 'failed':
      return `${head} The date is saved, but reminders could not be set up. Turn them on in Settings.`;
    case 'on':
    case 'turned-on': {
      const ahead = upcomingServiceReminders(input.due, input.schedule, input.now);
      const when =
        ahead.length === 0
          ? 'That is too soon for a reminder to fire, so none is set.'
          : `You will be reminded ${reminderWhenText(ahead.map((reminder) => reminder.offset))}.`;
      const note = input.readiness === 'turned-on' ? ' Reminders were off, so Regista turned them on.' : '';
      return `${head} ${when}${note}`;
    }
  }
}
