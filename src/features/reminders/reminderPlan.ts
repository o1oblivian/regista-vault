import { isSampleId } from '@/domain/assets/sampleItems';
import {
  DEFAULT_SCHEDULE,
  normalizeTime,
  resolveSchedule,
  stageFireAt,
  stageRoles,
  timeForStage,
  type ItemReminderOverride,
  type ReminderSchedule,
  type Stage,
} from '@/domain/reminders/reminderSchedule';
import { WARRANTY_LEAD_DAYS } from '@/domain/reminders/warrantyReminders';
import { isVaultItem } from '@/domain/vault/vaultPrivacy';
import { addDaysIso, daysBetweenIso, formatShortDate, toIsoDate } from '@/lib/dates';
import type { Asset, MaintenanceItem } from '@/types/asset';

import { categoryForStage, type CategorySpec } from './reminderActions';

export interface PlannedReminder {
  /** Stable across runs, so the same fact always yields the same reminder. */
  id: string;
  fireAt: Date;
  title: string;
  body: string;
  assetId: string;
  /** Extra facts the notification carries, so a button press needs no lookup. */
  data?: Record<string, unknown>;
  /** The buttons this notification shows. Warranty and listing reminders have none. */
  category?: CategorySpec;
}

export interface ReminderPlanInput {
  assets: readonly Asset[];
  maintenance: readonly MaintenanceItem[];
  /** The current moment. Reminders at or before it are dropped. */
  now: Date;
  /** The owner's global cadence and times. */
  schedule?: ReminderSchedule;
  /** Per-service changes, keyed by maintenance record id. */
  overrides?: Readonly<Record<string, ItemReminderOverride>>;
  /** Warranty days an item has chosen, when they are not the standard 14 and 3. Keyed by asset id. */
  warrantyLeads?: Readonly<Record<string, readonly number[]>>;
  /** Android shows three buttons at most, so the prompt carries fewer quick times there. */
  platform?: 'ios' | 'android';
  /** iOS keeps at most 64 pending local notifications, so the plan stays under that. */
  limit?: number;
  /** One optional reminder to add an accessory bought with an item. */
  accessoryNudge?: { assetId: string; fireAt: string; store: string; purchaseDate: string } | null;
}

export const MAX_PENDING_REMINDERS = 60;

/** A notification shows on the lock screen, so for a Vault item it says nothing about it and offers no buttons. */
function withoutDetails(reminder: PlannedReminder): PlannedReminder {
  const { category: _buttons, ...rest } = reminder;
  return { ...rest, title: 'A Vault item needs attention', body: 'Open Regista and unlock the Vault to see it.' };
}

function atTime(isoDate: string, time: string): Date {
  return stageFireAt(isoDate, 0, time);
}

function plural(count: number, unit: string): string {
  return `${count} ${unit}${count === 1 ? '' : 's'}`;
}

function dueNoun(title: string): string {
  const name = title.trim().toLowerCase();
  if (name.startsWith('calibration')) return 'Calibration';
  if (name.startsWith('compliance') || name.startsWith('inspection')) return 'Inspection';
  return 'Service';
}

function serviceStageContent(stage: Stage, item: MaintenanceItem): { title: string; body: string } {
  const noun = dueNoun(item.title);
  const body = `${item.title} for ${item.assetName}.`;
  const title = stage.offset === 0 ? `${noun} due today` : `${noun} due in ${plural(stage.offset, 'day')}`;
  if (stage.role !== 'prompt') return { title, body };
  const when = stage.final === 0 ? 'on the day' : `${plural(stage.final, 'day')} before`;
  return { title, body: `${body} When should we remind you ${when}?` };
}

/**
 * Every notification worth scheduling right now: a listed item's sold check-in, warranty expiries two weeks
 * and three days ahead, and each pending service at every stage of its cadence (7 days, 3 days and the day itself
 * unless the owner changed them), plus any snooze. Sold items stay quiet.
 * It is a pure function of the data, so the scheduler can
 * rebuild it after any change and reconcile the device with it. Only future moments are included,
 * soonest first, trimmed to the platform limit.
 */
export function buildReminderPlan({
  assets,
  maintenance,
  now,
  schedule = DEFAULT_SCHEDULE,
  overrides = {},
  warrantyLeads = {},
  platform = 'ios',
  limit = MAX_PENDING_REMINDERS,
  accessoryNudge = null,
}: ReminderPlanInput): PlannedReminder[] {
  const plan: PlannedReminder[] = [];
  const today = toIsoDate(now);

  const soldIds = new Set(assets.filter((asset) => asset.listingStatus === 'sold').map((asset) => asset.id));

  for (const asset of assets) {
    // Sample items are there to look at, so they never send a notification.
    if (soldIds.has(asset.id) || isSampleId(asset.id)) continue;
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
    for (const lead of warrantyLeads[asset.id] ?? WARRANTY_LEAD_DAYS) {
      plan.push({
        id: `warranty:${asset.id}:${lead}`,
        fireAt: atTime(addDaysIso(asset.warrantyEndDate, -lead), schedule.defaultTime),
        title: 'Warranty ending soon',
        body: `${asset.name} is covered for ${plural(lead, 'more day')}, until ${formatShortDate(asset.warrantyEndDate)}. Check your receipt is on file.`,
        assetId: asset.id,
      });
    }
  }

  for (const item of maintenance) {
    if (item.completedDate !== undefined || soldIds.has(item.assetId) || isSampleId(item.assetId)) continue;
    const override = overrides[item.id];
    const resolved = resolveSchedule(schedule, override);
    const stages = stageRoles(resolved.offsets);
    const last = stages[stages.length - 1];
    // The time chosen on the item is the moment the service itself is due. Earlier nudges keep their own times.
    const dueClock = normalizeTime(item.dueTime);
    const hasDayOf = stages.some((stage) => stage.offset === 0);

    for (const stage of stages) {
      const time = stage.offset === 0 && dueClock ? dueClock : timeForStage(resolved, stage.offset);
      plan.push({
        id: `service:${item.id}:${stage.offset}`,
        fireAt: stageFireAt(item.dueDate, stage.offset, time),
        ...serviceStageContent(stage, item),
        assetId: item.assetId,
        data: { kind: 'service', itemId: item.id, stage: stage.offset, next: stage.next, final: stage.final },
        category: categoryForStage(stage, resolved.quickTimes, platform),
      });
    }

    // A schedule with no "on the day" stage still needs one alert at the exact date and time, under a stable id
    // so a later change replaces it instead of leaving the old one behind.
    if (dueClock && !hasDayOf && last) {
      plan.push({
        id: `service:${item.id}:due`,
        fireAt: stageFireAt(item.dueDate, 0, dueClock),
        title: `${dueNoun(item.title)} due today`,
        body: `${item.title} for ${item.assetName}.`,
        assetId: item.assetId,
        data: { kind: 'service', itemId: item.id, stage: 0, final: 0 },
        category: categoryForStage({ ...last, offset: 0, role: 'due', next: undefined }, resolved.quickTimes, platform),
      });
    }

    // A snooze is one more reminder, kept until it has fired. It offers the same buttons as the last stage.
    if (override?.snoozeUntil !== undefined && last) {
      plan.push({
        id: `service:${item.id}:snooze`,
        fireAt: new Date(override.snoozeUntil),
        title: `${dueNoun(item.title)} reminder`,
        body: `${item.title} for ${item.assetName}, due ${formatShortDate(item.dueDate)}.`,
        assetId: item.assetId,
        data: { kind: 'service', itemId: item.id, stage: last.offset, final: last.final },
        category: categoryForStage({ ...last, role: 'due', next: undefined }, resolved.quickTimes, platform),
      });
    }
  }

  if (accessoryNudge) {
    const asset = assets.find((item) => item.id === accessoryNudge.assetId);
    if (asset && !soldIds.has(asset.id) && !isSampleId(asset.id)) {
      const store = accessoryNudge.store.trim();
      plan.push({
        id: `accessory:${asset.id}:${accessoryNudge.fireAt}`,
        fireAt: new Date(accessoryNudge.fireAt),
        title: 'Add an accessory?',
        body: store ? `Add an accessory bought with ${asset.name} at ${store}.` : `Add an accessory bought with ${asset.name}.`,
        assetId: asset.id,
        data: { type: 'accessory', store: accessoryNudge.store, purchaseDate: accessoryNudge.purchaseDate },
      });
    }
  }

  const inVault = new Set([
    ...assets.filter(isVaultItem).map((asset) => asset.id),
    ...maintenance.filter((item) => item.isVaultItem).map((item) => item.assetId),
  ]);

  return plan
    .map((reminder) => (inVault.has(reminder.assetId) ? withoutDetails(reminder) : reminder))
    .filter((reminder) => reminder.fireAt.getTime() > now.getTime())
    .sort((a, b) => a.fireAt.getTime() - b.fireAt.getTime() || a.id.localeCompare(b.id))
    .slice(0, limit);
}

/** What makes one reminder different from another on the device: when, what it says and which buttons it has. */
export function reminderSignature(reminder: PlannedReminder): string {
  return JSON.stringify([
    reminder.fireAt.getTime(),
    reminder.title,
    reminder.body,
    reminder.category?.identifier ?? null,
    reminder.data ?? null,
  ]);
}

/** A string that changes only when the set of reminders does, so unchanged data is not rescheduled. */
export function reminderPlanSignature(plan: readonly PlannedReminder[]): string {
  return plan.map((reminder) => `${reminder.id}@${reminderSignature(reminder)}`).join('|');
}
