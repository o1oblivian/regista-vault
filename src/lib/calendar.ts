import { toIsoDate } from '@/lib/dates';

/** Oldest year the picker will open. Covers vintage pieces without an endless scroll. */
export const FIRST_YEAR = 1920;

/** Years after this year that a warranty or a forward-dated purchase can still reach. */
export const YEAR_HORIZON = 30;

export const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

export const WEEKDAYS = [
  { letter: 'S', name: 'Sunday' },
  { letter: 'M', name: 'Monday' },
  { letter: 'T', name: 'Tuesday' },
  { letter: 'W', name: 'Wednesday' },
  { letter: 'T', name: 'Thursday' },
  { letter: 'F', name: 'Friday' },
  { letter: 'S', name: 'Saturday' },
] as const;

export interface CalendarCell {
  iso: string;
  inMonth: boolean;
}

export function lastCalendarYear(today = new Date()): number {
  return today.getFullYear() + YEAR_HORIZON;
}

/**
 * First column of the week, as `Date.getDay()` (0 Sunday … 6 Saturday).
 * Uses the locale's week info when the engine has it, otherwise the common
 * Sunday-start locales, and Monday for the rest (including en-AU).
 */
export function weekStart(locale = Intl.DateTimeFormat().resolvedOptions().locale): number {
  try {
    const info = (new Intl.Locale(locale) as Intl.Locale & { weekInfo?: { firstDay?: number } }).weekInfo;
    if (info && typeof info.firstDay === 'number') return info.firstDay % 7;
  } catch {
    // Intl.Locale.weekInfo is missing on some engines.
  }
  if (/^en-(US|CA|PH)/i.test(locale) || /^(ja|ko|th|zh)/i.test(locale)) return 0;
  return 1;
}

export function weekdayHeaders(start: number): readonly { letter: string; name: string }[] {
  const index = ((start % 7) + 7) % 7;
  return [...WEEKDAYS.slice(index), ...WEEKDAYS.slice(0, index)];
}

/**
 * The whole weeks that hold `monthIndex`, four to six of them. The cells before the 1st and after the last day are
 * only there to keep the columns lined up with the weekdays: they are `inMonth: false` and are not days to pick.
 * No week made only of the neighbouring months is included.
 */
export function monthCells(year: number, monthIndex: number, start = 1): CalendarCell[] {
  const firstWeekday = new Date(year, monthIndex, 1).getDay();
  const lead = (firstWeekday - start + 7) % 7;
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const weeks = Math.ceil((lead + daysInMonth) / 7);
  const gridStart = new Date(year, monthIndex, 1 - lead);
  const cells: CalendarCell[] = [];
  for (let i = 0; i < weeks * 7; i++) {
    const date = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
    cells.push({
      iso: toIsoDate(date),
      inMonth: date.getFullYear() === year && date.getMonth() === monthIndex,
    });
  }
  return cells;
}

export function addMonths(year: number, monthIndex: number, delta: number): { year: number; monthIndex: number } {
  const date = new Date(year, monthIndex + delta, 1);
  return { year: date.getFullYear(), monthIndex: date.getMonth() };
}

/** Twelve years on the page that contains `anchor`, clipped to the allowed range. */
export function yearBlock(anchor: number, min: number, max: number): number[] {
  const span = 12;
  const clamped = Math.min(max, Math.max(min, anchor));
  const start = min + Math.floor((clamped - min) / span) * span;
  const years: number[] = [];
  for (let year = start; year < start + span && year <= max; year++) years.push(year);
  return years;
}
