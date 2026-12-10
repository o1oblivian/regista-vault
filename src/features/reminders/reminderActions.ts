import {
  formatTimeLabel,
  MAX_STAGES,
  sanitizeOverride,
  sanitizeOffsets,
  timeFromToken,
  timeToken,
  type ItemReminderOverride,
  type Stage,
} from './reminderSchedule';

/**
 * The buttons on a reminder notification, and what each one does. Categories are fixed lists of buttons that the
 * phone registers ahead of time, so a button's label cannot change per notification. The label is therefore part of
 * the category id: "Remind in 3 days" and "Remind in 2 days" are two categories. Category ids may not contain `:`
 * or `-`, so they are plain letters and digits.
 */

/** Android shows at most three buttons on a notification. */
const ANDROID_ACTION_LIMIT = 3;
/** The open-the-app button is always last, and always present on the prompt. */
const CUSTOM_ACTION = 'custom';

export type ReminderAction =
  | { type: 'remindNext' }
  | { type: 'time'; time: string }
  | { type: 'custom' }
  | { type: 'snooze'; until: 'twoHours' | 'tomorrow' }
  | { type: 'complete' }
  | { type: 'open' };

export interface ActionButton {
  identifier: string;
  title: string;
  /** True when the app has to come to the front: it needs the screen, not just the database. */
  needsApp: boolean;
  destructive?: boolean;
}

export interface CategorySpec {
  identifier: string;
  actions: ActionButton[];
}

export function remindLabel(next: number): string {
  if (next === 0) return 'Remind on the day';
  return `Remind in ${next} ${next === 1 ? 'day' : 'days'}`;
}

/** The buttons for one stage's notification. Pass `platform` so Android is held to its three-button limit. */
export function categoryForStage(
  stage: Stage,
  quickTimes: readonly string[],
  platform: 'ios' | 'android' = 'ios'
): CategorySpec {
  if (stage.role === 'lead' && stage.next !== undefined) {
    return {
      identifier: `reminderLead${stage.next}`,
      actions: [
        { identifier: 'remindNext', title: remindLabel(stage.next), needsApp: false },
        { identifier: 'complete', title: 'Mark done', needsApp: false },
      ],
    };
  }

  if (stage.role === 'prompt') {
    const room = platform === 'android' ? ANDROID_ACTION_LIMIT - 1 : quickTimes.length;
    const shown = quickTimes.slice(0, room);
    return {
      identifier: `reminderPrompt${shown.map((time) => `T${timeToken(time)}`).join('')}`,
      actions: [
        ...shown.map((time) => ({ identifier: `at${timeToken(time)}`, title: formatTimeLabel(time), needsApp: false })),
        { identifier: CUSTOM_ACTION, title: 'Custom time…', needsApp: true },
      ],
    };
  }

  return {
    identifier: 'reminderDue',
    actions: [
      { identifier: 'snoozeTwoHours', title: 'Snooze 2 hours', needsApp: false },
      { identifier: 'snoozeTomorrow', title: 'Tomorrow', needsApp: false },
      { identifier: 'complete', title: 'Mark complete', needsApp: false },
    ],
  };
}

/** What a tap on the notification, or one of its buttons, asks for. Unknown ids read as a plain open. */
export function parseActionId(actionIdentifier: string, defaultIdentifier: string): ReminderAction {
  if (actionIdentifier === defaultIdentifier) return { type: 'open' };
  switch (actionIdentifier) {
    case 'remindNext':
      return { type: 'remindNext' };
    case CUSTOM_ACTION:
      return { type: 'custom' };
    case 'snoozeTwoHours':
      return { type: 'snooze', until: 'twoHours' };
    case 'snoozeTomorrow':
      return { type: 'snooze', until: 'tomorrow' };
    case 'complete':
      return { type: 'complete' };
    default: {
      if (actionIdentifier.startsWith('at')) {
        const time = timeFromToken(actionIdentifier.slice(2));
        if (time) return { type: 'time', time };
      }
      return { type: 'open' };
    }
  }
}

/** The facts a service notification carries so a button can act on it with no other lookup. */
export interface StageData {
  assetId: string;
  itemId: string;
  stage: number;
  /** The stage that follows, if there is one. */
  next?: number;
  /** The last stage: the one a quick time or snooze is about. */
  final: number;
}

export function stageData(raw: Record<string, unknown> | undefined): StageData | null {
  if (!raw || raw.kind !== 'service') return null;
  const { assetId, itemId, stage, next, final } = raw;
  if (typeof assetId !== 'string' || typeof itemId !== 'string') return null;
  if (typeof stage !== 'number' || typeof final !== 'number') return null;
  return { assetId, itemId, stage, next: typeof next === 'number' ? next : undefined, final };
}

export const TWO_HOURS_MS = 2 * 60 * 60 * 1000;

/** The stage list with `offset` added, or `undefined` when it is already there (nothing to override) or full. */
function addedStage(offsets: readonly number[], offset: number): number[] | undefined {
  if (offsets.includes(offset) || offsets.length >= MAX_STAGES) return undefined;
  return sanitizeOffsets([...offsets, offset]) ?? undefined;
}

export interface ReduceContext {
  data: StageData;
  /** Stages this service has now, global or its own. */
  offsets: readonly number[];
  /** When the response happened. */
  now: Date;
  /** Local time of the final stage, `HH:mm`, for "tomorrow". */
  finalTime: string;
}

/**
 * The service's overrides after a button press. Pure, so a press means the same thing in the app, in a background
 * task and in a test. Presses that change nothing (open, custom, complete) return the override untouched.
 */
export function reduceOverride(
  current: ItemReminderOverride | undefined,
  action: ReminderAction,
  { data, offsets, now, finalTime }: ReduceContext
): ItemReminderOverride | undefined {
  const next: ItemReminderOverride = { ...current };

  switch (action.type) {
    case 'remindNext': {
      // The stage is usually already on, and then this press only confirms it. Otherwise this service gains it.
      const added = data.next === undefined ? undefined : addedStage(offsets, data.next);
      if (!added) return current;
      next.offsets = added;
      break;
    }
    case 'time': {
      const added = addedStage(offsets, data.final);
      if (added) next.offsets = added;
      next.stageTimes = { ...next.stageTimes, [String(data.final)]: action.time };
      next.snoozeUntil = undefined;
      break;
    }
    case 'snooze': {
      if (action.until === 'twoHours') {
        next.snoozeUntil = now.getTime() + TWO_HOURS_MS;
      } else {
        const [hour, minute] = finalTime.split(':').map(Number);
        const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, hour, minute, 0, 0);
        next.snoozeUntil = tomorrow.getTime();
      }
      break;
    }
    default:
      return current;
  }

  return sanitizeOverride(next) ?? undefined;
}

/** True once the override holds nothing worth keeping. */
export function isEmptyOverride(override: ItemReminderOverride | undefined): boolean {
  return override === undefined || sanitizeOverride(override) === null;
}
