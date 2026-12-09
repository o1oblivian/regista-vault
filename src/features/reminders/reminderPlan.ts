import { addDaysIso, daysBetweenIso, formatShortDate, parseIsoDate, toIsoDate } from '@/lib/dates';
import type { Asset, MaintenanceItem } from '@/types/asset';

export interface PlannedReminder {
  /** Stable across runs, so the same fact always yields the same reminder. */
  id: string;
  fireAt: Date;
  title: string;
  body: string;
  assetId: string;
}

export interface ReminderPlanInput {
  assets: readonly Asset[];
  maintenance: readonly MaintenanceItem[];
  /** The current moment. Reminders at or before it are dropped. */
  now: Date;
  /** Local hour of day reminders fire at. */
  hour?: number;
  /** iOS keeps at most 64 pending local notifications, so the plan stays under that. */
  limit?: number;
}

/** Days before a warranty ends that the owner is reminded. */
export const WARRANTY_LEAD_DAYS: readonly number[] = [14, 3];
/** Days before a service is due that the owner is reminded, besides the day itself. */
export const SERVICE_LEAD_DAYS: readonly number[] = [3, 0];

export const MAX_PENDING_REMINDERS = 60;

function atHour(isoDate: string, hour: number): Date {
  const date = parseIsoDate(isoDate);
  date.setHours(hour, 0, 0, 0);
  return date;
}

function plural(count: number, unit: string): string {
  return `${count} ${unit}${count === 1 ? '' : 's'}`;
}

/**
 * Every notification worth scheduling right now: a listed item's sold check-in, warranty expiries two weeks
 * and three days ahead, and each pending service three days ahead and on the day. Sold items stay quiet.
 * It is a pure function of the data, so the scheduler can
 * rebuild it after any change and replace the old set wholesale. Only future moments are included,
 * soonest first, trimmed to the platform limit.
 */
export function buildReminderPlan({
  assets,
  maintenance,
  now,
  hour = 9,
  limit = MAX_PENDING_REMINDERS,
}: ReminderPlanInput): PlannedReminder[] {
  const plan: PlannedReminder[] = [];
  const today = toIsoDate(now);

  const soldIds = new Set(assets.filter((asset) => asset.listingStatus === 'sold').map((asset) => asset.id));

  for (const asset of assets) {
    if (soldIds.has(asset.id)) continue;
    if (asset.listingStatus === 'listed' && asset.listingCheckAt !== undefined) {
      plan.push({
        id: `listing:${asset.id}:${asset.listingCheckAt}`,
        fireAt: new Date(asset.listingCheckAt),
        title: 'Has it sold?',
        body: `Has ${asset.name} sold yet?`,
        assetId: asset.id,
      });
    }
    if (daysBetweenIso(today, asset.warrantyEndDate) < 0) continue;
    for (const lead of WARRANTY_LEAD_DAYS) {
      plan.push({
        id: `warranty:${asset.id}:${lead}`,
        fireAt: atHour(addDaysIso(asset.warrantyEndDate, -lead), hour),
        title: 'Warranty ending soon',
        body: `${asset.name} is covered for ${plural(lead, 'more day')}, until ${formatShortDate(asset.warrantyEndDate)}. Check your receipt is on file.`,
        assetId: asset.id,
      });
    }
  }

  for (const item of maintenance) {
    if (item.completedDate !== undefined || soldIds.has(item.assetId)) continue;
    for (const lead of SERVICE_LEAD_DAYS) {
      plan.push({
        id: `service:${item.id}:${lead}`,
        fireAt: atHour(addDaysIso(item.dueDate, -lead), hour),
        title: lead === 0 ? 'Service due today' : `Service due in ${plural(lead, 'day')}`,
        body: `${item.title} for ${item.assetName}.`,
        assetId: item.assetId,
      });
    }
  }

  return plan
    .filter((reminder) => reminder.fireAt.getTime() > now.getTime())
    .sort((a, b) => a.fireAt.getTime() - b.fireAt.getTime() || a.id.localeCompare(b.id))
    .slice(0, limit);
}

/** A string that changes only when the set of reminders does, so unchanged data is not rescheduled. */
export function reminderPlanSignature(plan: readonly PlannedReminder[]): string {
  return plan.map((reminder) => `${reminder.id}@${reminder.fireAt.getTime()}`).join('|');
}
