import { isValidIsoDate } from '@/lib/dates';

/** The name on the queue. "Inspection" is stored so older reminders still match; the screen says what it is. */
export function serviceLabel(title: string): string {
  if (title === 'Inspection') return 'Safety inspection';
  if (title === 'Service') return 'Routine service';
  return title;
}

/** "Every 180 days", or nothing when this task does not repeat. */
export function repeatLabel(days: number | undefined): string {
  if (!days) return '';
  return `Every ${days} ${days === 1 ? 'day' : 'days'}`;
}

/** In warranty, Warranty ended, or No warranty on file. Compared as ISO dates, which sort in calendar order. */
export function warrantyStanding(end: string | undefined, today: string): string {
  if (!end || !isValidIsoDate(end)) return 'No warranty on file';
  return end < today ? 'Warranty ended' : 'In warranty';
}
