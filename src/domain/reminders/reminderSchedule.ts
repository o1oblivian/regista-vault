import { addDaysIso, formatShortDate, isValidIsoDate, parseIsoDate } from '@/lib/dates';

/**
 * The multi-stage reminder cadence. A service has a due date; the owner is nudged a set number of days before
 * it, at a time of day they chose. Everything here is plain data and pure functions, so it can be stored as
 * JSON, merged (a global default under a per-reminder override) and tested without a phone.
 */

/** Days before the due date, soonest-last. `0` is the day itself. */
export const DEFAULT_OFFSETS: readonly number[] = [7, 3, 0];
export const DEFAULT_TIME = '09:00';
/** The one-tap times offered on the 3-day prompt. Three keeps the prompt to four buttons with "Custom time…". */
export const DEFAULT_QUICK_TIMES: readonly string[] = ['07:00', '09:00', '13:00'];

export const MAX_OFFSET_DAYS = 60;
/** Four stages keep a long list of services under the 64 pending notifications iOS allows. */
export const MAX_STAGES = 4;
export const MAX_QUICK_TIMES = 3;

export interface ReminderSchedule {
  /** Enabled stages, as days before the due date. Largest first. */
  offsets: number[];
  /** `HH:mm`, 24 hour, local time. */
  defaultTime: string;
  /** A time for one stage, keyed by its offset (`"3"`). Anything missing uses `defaultTime`. */
  stageTimes: Record<string, string>;
  /** One-tap times on the prompt notification. */
  quickTimes: string[];
}

/** What one service changes. Anything left out falls back to the global schedule. */
export interface ItemReminderOverride {
  offsets?: number[];
  defaultTime?: string;
  stageTimes?: Record<string, string>;
  quickTimes?: string[];
  /** One-off nudge set by a Snooze action, as epoch milliseconds. */
  snoozeUntil?: number;
}

/** A schedule ready to use: every enabled stage has its time worked out. */
export interface ResolvedSchedule {
  offsets: number[];
  /** `HH:mm` for each enabled stage, keyed by offset. */
  times: Record<string, string>;
  quickTimes: string[];
}

export const DEFAULT_SCHEDULE: ReminderSchedule = {
  offsets: [...DEFAULT_OFFSETS],
  defaultTime: DEFAULT_TIME,
  stageTimes: {},
  quickTimes: [...DEFAULT_QUICK_TIMES],
};

// ---------------------------------------------------------------------------------------------- time of day

const TIME_PATTERN = /^([01]?\d|2[0-3]):([0-5]\d)$/;

/** `"7:5"`-style input becomes `"07:05"`. Anything that is not a time of day becomes `null`. */
export function normalizeTime(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const match = TIME_PATTERN.exec(value.trim());
  if (!match) return null;
  return `${match[1].padStart(2, '0')}:${match[2]}`;
}

export function parseTime(value: string): { hour: number; minute: number } {
  const [hour, minute] = value.split(':').map(Number);
  return { hour, minute };
}

export function toTime(hour: number, minute: number): string {
  const h = ((Math.round(hour) % 24) + 24) % 24;
  const m = ((Math.round(minute) % 60) + 60) % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export type Meridiem = 'AM' | 'PM';

/** Splits `HH:mm` into the hour, minute and half-day shown on the set-time control. */
export function clockFromTime(value: string): { hour: string; minute: string; meridiem: Meridiem } {
  const { hour, minute } = parseTime(normalizeTime(value) ?? DEFAULT_TIME);
  return {
    hour: String(hour % 12 === 0 ? 12 : hour % 12),
    minute: String(minute).padStart(2, '0'),
    meridiem: hour >= 12 ? 'PM' : 'AM',
  };
}

/** Hour 1–12, minute 0–59 and AM or PM become `HH:mm`. Anything else is `null`. */
export function timeFromClock(hourText: string, minuteText: string, meridiem: Meridiem): string | null {
  if (!/^\d{1,2}$/.test(hourText.trim()) || !/^\d{1,2}$/.test(minuteText.trim())) return null;
  const hour12 = Number(hourText);
  const minute = Number(minuteText);
  if (hour12 < 1 || hour12 > 12 || minute > 59) return null;
  const hour24 = meridiem === 'AM' ? (hour12 === 12 ? 0 : hour12) : hour12 === 12 ? 12 : hour12 + 12;
  return toTime(hour24, minute);
}

/** `13:00` as "1:00 PM", the way the phone's own clock reads in the buttons. */
export function formatTimeLabel(value: string): string {
  const { hour, minute } = parseTime(value);
  const suffix = hour >= 12 ? 'PM' : 'AM';
  const twelve = hour % 12 === 0 ? 12 : hour % 12;
  return `${twelve}:${String(minute).padStart(2, '0')} ${suffix}`;
}

/** "20 Dec 2026 at 9:00 AM". A missing or unreadable time is 9:00 AM. A missing date is "None scheduled". */
export function describeServiceWhen(date: string | undefined, time: string | undefined): string {
  if (!date || !isValidIsoDate(date)) return 'None scheduled';
  return `${formatShortDate(date)} at ${formatTimeLabel(normalizeTime(time) ?? DEFAULT_TIME)}`;
}

/** Short action id for a time: `13:00` is `1300`. Notification ids may not contain `:` or `-`. */
export function timeToken(value: string): string {
  return value.replace(':', '');
}

export function timeFromToken(token: string): string | null {
  return /^\d{4}$/.test(token) ? normalizeTime(`${token.slice(0, 2)}:${token.slice(2)}`) : null;
}

// ---------------------------------------------------------------------------------------------- sanitising

/** Whole days, each 0 to 60, no repeats, largest first, at most four. `null` when nothing valid is left. */
export function sanitizeOffsets(value: unknown): number[] | null {
  if (!Array.isArray(value)) return null;
  const days = new Set<number>();
  for (const entry of value) {
    if (typeof entry === 'number' && Number.isInteger(entry) && entry >= 0 && entry <= MAX_OFFSET_DAYS) days.add(entry);
  }
  const sorted = [...days].sort((a, b) => b - a).slice(0, MAX_STAGES);
  return sorted.length > 0 ? sorted : null;
}

export function sanitizeQuickTimes(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  const times: string[] = [];
  for (const entry of value) {
    const time = normalizeTime(entry);
    if (time && !times.includes(time)) times.push(time);
  }
  return times.length > 0 ? times.slice(0, MAX_QUICK_TIMES) : null;
}

function sanitizeStageTimes(value: unknown): Record<string, string> | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const times: Record<string, string> = {};
  for (const [key, entry] of Object.entries(value)) {
    const offset = Number(key);
    const time = normalizeTime(entry);
    if (Number.isInteger(offset) && offset >= 0 && offset <= MAX_OFFSET_DAYS && time) times[String(offset)] = time;
  }
  return times;
}

/** A stored JSON value, or null when it is missing or not valid JSON. */
export function readJson(raw: string | null | undefined): unknown {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Reads the stored global schedule. Anything damaged or missing falls back, field by field, to the default. */
export function parseSchedule(raw: string | null | undefined): ReminderSchedule {
  const data = readJson(raw);
  if (!isRecord(data)) return cloneSchedule(DEFAULT_SCHEDULE);
  return {
    offsets: sanitizeOffsets(data.offsets) ?? [...DEFAULT_OFFSETS],
    defaultTime: normalizeTime(data.defaultTime) ?? DEFAULT_TIME,
    stageTimes: sanitizeStageTimes(data.stageTimes) ?? {},
    quickTimes: sanitizeQuickTimes(data.quickTimes) ?? [...DEFAULT_QUICK_TIMES],
  };
}

export function cloneSchedule(schedule: ReminderSchedule): ReminderSchedule {
  return {
    offsets: [...schedule.offsets],
    defaultTime: schedule.defaultTime,
    stageTimes: { ...schedule.stageTimes },
    quickTimes: [...schedule.quickTimes],
  };
}

/** The same schedule with every field checked. Used before anything is saved. */
export function sanitizeSchedule(schedule: Partial<ReminderSchedule>): ReminderSchedule {
  return parseSchedule(JSON.stringify(schedule));
}

export function sanitizeOverride(value: unknown): ItemReminderOverride | null {
  if (!isRecord(value)) return null;
  const override: ItemReminderOverride = {};
  const offsets = sanitizeOffsets(value.offsets);
  if (offsets) override.offsets = offsets;
  const defaultTime = normalizeTime(value.defaultTime);
  if (defaultTime) override.defaultTime = defaultTime;
  const stageTimes = sanitizeStageTimes(value.stageTimes);
  if (stageTimes && Object.keys(stageTimes).length > 0) override.stageTimes = stageTimes;
  const quickTimes = sanitizeQuickTimes(value.quickTimes);
  if (quickTimes) override.quickTimes = quickTimes;
  if (typeof value.snoozeUntil === 'number' && Number.isFinite(value.snoozeUntil)) override.snoozeUntil = value.snoozeUntil;
  return Object.keys(override).length > 0 ? override : null;
}

/** Reads the stored per-service overrides, keyed by maintenance record id. */
export function parseOverrides(raw: string | null | undefined): Record<string, ItemReminderOverride> {
  const data = readJson(raw);
  const overrides: Record<string, ItemReminderOverride> = {};
  if (!isRecord(data)) return overrides;
  for (const [id, value] of Object.entries(data)) {
    const override = sanitizeOverride(value);
    if (override) overrides[id] = override;
  }
  return overrides;
}

// ---------------------------------------------------------------------------------------------- resolving

/**
 * The schedule one service really uses. Per-service settings win over the global ones, and for a stage's time
 * the order is: that stage's own time on the service, the service's default time, that stage's global time,
 * the global default time.
 */
export function resolveSchedule(global: ReminderSchedule, override?: ItemReminderOverride): ResolvedSchedule {
  const offsets = override?.offsets ?? global.offsets;
  const times: Record<string, string> = {};
  for (const offset of offsets) {
    const key = String(offset);
    times[key] =
      override?.stageTimes?.[key] ?? override?.defaultTime ?? global.stageTimes[key] ?? global.defaultTime;
  }
  return { offsets: [...offsets], times, quickTimes: [...(override?.quickTimes ?? global.quickTimes)] };
}

function sameList<T>(a: readonly T[], b: readonly T[]): boolean {
  return a.length === b.length && a.every((value, index) => value === b[index]);
}

/** What `global` gives a stage when a service changes nothing. */
function globalTime(global: ReminderSchedule, offset: number): string {
  return global.stageTimes[String(offset)] ?? global.defaultTime;
}

/**
 * The draft a service editor starts from: the global schedule with this service's changes laid over it, so every
 * field is filled in and the screen can show and edit a complete schedule.
 */
export function draftFromOverride(global: ReminderSchedule, override?: ItemReminderOverride): ReminderSchedule {
  return {
    offsets: [...(override?.offsets ?? global.offsets)],
    defaultTime: override?.defaultTime ?? global.defaultTime,
    stageTimes: { ...global.stageTimes, ...override?.stageTimes },
    quickTimes: [...(override?.quickTimes ?? global.quickTimes)],
  };
}

/**
 * The smallest override that makes a service behave like `draft`, or `undefined` when it matches the global
 * schedule. A snooze already set on the service is carried over. The result resolves to exactly the times the
 * draft shows: when the service's own default time differs, every stage gets an explicit time, because a
 * service default would otherwise outrank a global per-stage time.
 */
export function diffOverride(
  global: ReminderSchedule,
  draft: ReminderSchedule,
  existing?: ItemReminderOverride
): ItemReminderOverride | undefined {
  const next: ItemReminderOverride = {};
  if (!sameList(draft.offsets, global.offsets)) next.offsets = [...draft.offsets];
  if (!sameList(draft.quickTimes, global.quickTimes)) next.quickTimes = [...draft.quickTimes];

  const defaultChanged = draft.defaultTime !== global.defaultTime;
  if (defaultChanged) next.defaultTime = draft.defaultTime;

  const stageTimes: Record<string, string> = {};
  for (const offset of draft.offsets) {
    const key = String(offset);
    const shown = draft.stageTimes[key] ?? draft.defaultTime;
    if (defaultChanged || shown !== globalTime(global, offset)) stageTimes[key] = shown;
  }
  if (Object.keys(stageTimes).length > 0) next.stageTimes = stageTimes;

  if (existing?.snoozeUntil !== undefined) next.snoozeUntil = existing.snoozeUntil;
  return sanitizeOverride(next) ?? undefined;
}

/** "7 days, 3 days, on the day" for the row value in Settings. */
export function summarizeOffsets(
  offsets: readonly number[],
  translate?: (key: string, options?: Record<string, string | number>) => string
): string {
  return offsets
    .map((offset) =>
      offset === 0
        ? translate
          ? translate('settings.reminderDayOf')
          : 'Day of'
        : translate
          ? translate('settings.reminderDaysShort', { count: offset })
          : `${offset}d`
    )
    .join(' · ');
}

export function timeForStage(schedule: ResolvedSchedule, offset: number): string {
  return schedule.times[String(offset)] ?? DEFAULT_TIME;
}

/** The local moment a stage fires: `offset` days before the due date, at `time`. */
export function stageFireAt(dueDate: string, offset: number, time: string): Date {
  const date = parseIsoDate(addDaysIso(dueDate, -offset));
  const { hour, minute } = parseTime(time);
  date.setHours(hour, minute, 0, 0);
  return date;
}

// ---------------------------------------------------------------------------------------------- stage roles

/**
 * What a stage is for. The earliest stages are a heads-up (`lead`), the stage just before the last asks when
 * to be reminded on the day (`prompt`), and the last one is the reminder itself (`due`). With the default 7,
 * 3, 0 that reads: 7 days is the lead, 3 days is the prompt, the day itself is due.
 */
export type StageRole = 'lead' | 'prompt' | 'due';

export interface Stage {
  offset: number;
  role: StageRole;
  /** The stage that follows this one, if any. */
  next?: number;
  /** The final stage, the one a quick time or snooze is about. */
  final: number;
}

export function stageRoles(offsets: readonly number[]): Stage[] {
  const ordered = [...offsets].sort((a, b) => b - a);
  if (ordered.length === 0) return [];
  const final = ordered[ordered.length - 1];
  return ordered.map((offset, index) => {
    const next = ordered[index + 1];
    const role: StageRole = next === undefined ? 'due' : index === ordered.length - 2 ? 'prompt' : 'lead';
    return { offset, role, next, final };
  });
}

/** Turns a stage's day count into words: "on the day", "1 day before", "7 days before". */
export function describeOffset(offset: number): string {
  if (offset === 0) return 'On the day';
  return `${offset} ${offset === 1 ? 'day' : 'days'} before`;
}
