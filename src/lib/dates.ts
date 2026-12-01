const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** Parses a calendar date (`YYYY-MM-DD`) as local midnight, avoiding UTC off-by-one shifts. */
export function parseIsoDate(isoDate: string): Date {
  const [year, month, day] = isoDate.split('-').map(Number);
  return new Date(year, month - 1, day);
}

export function toIsoDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export function todayIso(): string {
  return toIsoDate(new Date());
}

/** True for a real calendar date written as `YYYY-MM-DD` (rejects 2026-02-31). */
export function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  return toIsoDate(parseIsoDate(value)) === value;
}

/** `isoDate` shifted by whole days (negative for the past). */
export function addDaysIso(isoDate: string, days: number): string {
  const date = parseIsoDate(isoDate);
  date.setDate(date.getDate() + days);
  return toIsoDate(date);
}

/** `isoDate` shifted by calendar months, clamping to month end (31 Jan + 1 month = 28 Feb). */
export function addMonthsIso(isoDate: string, months: number): string {
  const date = parseIsoDate(isoDate);
  const targetDay = date.getDate();
  date.setDate(1);
  date.setMonth(date.getMonth() + months);
  const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  date.setDate(Math.min(targetDay, lastDay));
  return toIsoDate(date);
}

/** Calendar date `offsetDays` from today (negative for the past), as `YYYY-MM-DD`. */
export function isoDateFromToday(offsetDays: number): string {
  return addDaysIso(todayIso(), offsetDays);
}

/** Whole calendar days from today until `isoDate`. Negative when the date has passed. */
export function daysUntil(isoDate: string): number {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((parseIsoDate(isoDate).getTime() - startOfToday.getTime()) / MS_PER_DAY);
}

/** Whole calendar days from `fromIso` to `toIso`. Negative when `toIso` is earlier. */
export function daysBetweenIso(fromIso: string, toIso: string): number {
  return Math.round((parseIsoDate(toIso).getTime() - parseIsoDate(fromIso).getTime()) / MS_PER_DAY);
}

export function formatShortDate(isoDate: string): string {
  return parseIsoDate(isoDate).toLocaleDateString('en-AU', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}
