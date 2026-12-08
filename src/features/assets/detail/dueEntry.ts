import { addDaysIso, daysBetweenIso, isValidIsoDate } from '@/lib/dates';

/** Far enough for a yearly service booked a decade out, and no further. */
export const MAX_DUE_DAYS = 3650;

/** The calendar date that is `days` after `today`, including zero (due today). */
export function dueDateForDays(today: string, days: number): string {
  return addDaysIso(today, days);
}

/**
 * Whole days from `today` until `due`. Null when `due` is not a real date, is already past, or is past the limit.
 * Zero means the work is next due today.
 */
export function daysForDueDate(today: string, due: string): number | null {
  if (!isValidIsoDate(due) || !isValidIsoDate(today)) return null;
  const days = daysBetweenIso(today, due);
  if (days < 0 || days > MAX_DUE_DAYS) return null;
  return days;
}
