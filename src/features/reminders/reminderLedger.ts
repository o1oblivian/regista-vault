import { reminderSignature, type PlannedReminder } from './reminderPlan';

/**
 * The record of what this phone was last told to deliver: notification id to a fingerprint of when and what.
 * It is saved on the phone, so a change (a moved due date, a finished service, a new time) cancels exactly the
 * notifications that are stale and schedules exactly the new ones, with no gap where nothing is pending.
 */
export type ScheduleLedger = Record<string, string>;

/** Ids Regista schedules itself. Anything else pending on the phone is left alone. */
const MANAGED_PREFIXES = ['warranty:', 'service:', 'listing:'] as const;

export function isManagedId(id: string): boolean {
  return MANAGED_PREFIXES.some((prefix) => id.startsWith(prefix));
}

export function ledgerOf(plan: readonly PlannedReminder[]): ScheduleLedger {
  const ledger: ScheduleLedger = {};
  for (const reminder of plan) ledger[reminder.id] = reminderSignature(reminder);
  return ledger;
}

export function parseLedger(raw: string | null | undefined): ScheduleLedger {
  if (!raw) return {};
  try {
    const data: unknown = JSON.parse(raw);
    if (typeof data !== 'object' || data === null || Array.isArray(data)) return {};
    const ledger: ScheduleLedger = {};
    for (const [id, signature] of Object.entries(data)) {
      if (typeof signature === 'string') ledger[id] = signature;
    }
    return ledger;
  } catch {
    return {};
  }
}

export interface ScheduleChanges {
  /** Notification ids to cancel: finished, moved out of the plan, or no longer wanted. */
  cancel: string[];
  /** Reminders to schedule: new ones, ones that changed, and ones the phone lost. */
  schedule: PlannedReminder[];
}

/**
 * What to do so the phone matches `plan`. `deviceIds` is what the system says is pending right now. When it is
 * known, a reminder the system dropped (a restart, a cleared app) is scheduled again, and a stray one that is not
 * in the record is cancelled. Without it the record alone is trusted.
 */
export function reconcile(
  plan: readonly PlannedReminder[],
  ledger: ScheduleLedger,
  deviceIds?: readonly string[]
): ScheduleChanges {
  const wanted = ledgerOf(plan);
  const pending = deviceIds ? new Set(deviceIds.filter(isManagedId)) : null;

  const known = new Set<string>([...Object.keys(ledger), ...(pending ?? [])]);
  const cancel = [...known].filter((id) => !(id in wanted)).sort();

  const schedule = plan.filter((reminder) => {
    if (ledger[reminder.id] !== wanted[reminder.id]) return true;
    return pending !== null && !pending.has(reminder.id);
  });

  return { cancel, schedule };
}
