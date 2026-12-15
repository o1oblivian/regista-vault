import { addDaysIso } from '@/lib/dates';

/** The day a tax year starts: month 1 to 12, and the day of that month. */
interface YearStart {
  month: number;
  day: number;
}

const CALENDAR_YEAR: YearStart = { month: 1, day: 1 };

/**
 * Where a tax year starts, by the currency that stands for the owner's country (the same key the tax regions use).
 * Anywhere not listed is read as the calendar year. These label a list of purchases by date; they are not advice,
 * and Regista still never decides what can be claimed.
 */
const YEAR_STARTS: Readonly<Record<string, YearStart>> = {
  AUD: { month: 7, day: 1 },
  NZD: { month: 4, day: 1 },
  GBP: { month: 4, day: 6 },
  INR: { month: 4, day: 1 },
  ZAR: { month: 3, day: 1 },
};

export interface TaxYear {
  /** "2025-26", or "2026" for a calendar year. Stable, and safe in a file name. */
  key: string;
  /** What a chip says: "2025–26", or "2026". */
  label: string;
  /** First and last day of the year, as `YYYY-MM-DD`. */
  start: string;
  end: string;
}

const pad = (value: number): string => String(value).padStart(2, '0');

function yearStartFor(regionCode: string | undefined): YearStart {
  return (regionCode !== undefined ? YEAR_STARTS[regionCode] : undefined) ?? CALENDAR_YEAR;
}

/** The tax year a date falls in, for the country the currency stands for. An invalid date has none. */
export function taxYearOf(isoDate: string, regionCode: string | undefined): TaxYear | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return undefined;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const first = yearStartFor(regionCode);
  const startYear = month > first.month || (month === first.month && day >= first.day) ? year : year - 1;
  const start = `${startYear}-${pad(first.month)}-${pad(first.day)}`;
  const end = addDaysIso(`${startYear + 1}-${pad(first.month)}-${pad(first.day)}`, -1);
  const calendar = first.month === 1 && first.day === 1;
  const short = pad((startYear + 1) % 100);
  return {
    key: calendar ? String(startYear) : `${startYear}-${short}`,
    label: calendar ? String(startYear) : `${startYear}–${short}`,
    start,
    end,
  };
}

/** The distinct tax years the dates fall in, newest first. */
export function taxYearsOf(dates: readonly string[], regionCode: string | undefined): TaxYear[] {
  const years = new Map<string, TaxYear>();
  for (const date of dates) {
    const year = taxYearOf(date, regionCode);
    if (year && !years.has(year.key)) years.set(year.key, year);
  }
  return [...years.values()].sort((a, b) => (a.start < b.start ? 1 : a.start > b.start ? -1 : 0));
}

/** True when the date is inside the year, both ends included. */
export function inTaxYear(isoDate: string, year: Pick<TaxYear, 'start' | 'end'>): boolean {
  return isoDate >= year.start && isoDate <= year.end;
}
