import type { SQLiteDatabase } from 'expo-sqlite';
import { Platform } from 'react-native';

import { listAssets } from '@/db/repositories/assets';
import { completeMaintenance, getMaintenanceItem, listMaintenance } from '@/db/repositories/maintenance';
import { clearAccessoryNudge, getAccessoryNudge, getRemindersEnabled } from '@/db/repositories/preferences';
import {
  getReminderOverrides,
  getReminderSchedule,
  getWarrantyReminderLeads,
  updateReminderOverride,
} from '@/db/repositories/reminderSettings';
import { VaultLockedError } from '@/db/repositories/vaultAccess';
import { resolveSchedule, timeForStage } from '@/domain/reminders/reminderSchedule';
import { keyValueStore } from '@/lib/keyValueStore';

import type { NativeNotificationResponse } from './notificationsModule';
import { parseActionId, reduceOverride, stageData } from './reminderActions';
import { buildReminderPlan } from './reminderPlan';
import { applyReminderPlan } from './scheduler';

/** The last response this phone acted on, so the same press is never applied twice (a listener and a cold start can both see it). */
const HANDLED_KEY = 'regista.reminders.lastHandled';

export type ResponseOutcome =
  /** Nothing for the screen to do. A button already did its work. */
  | { type: 'none' }
  /** Show the item the reminder is about. */
  | { type: 'openAsset'; assetId: string }
  /** Show the list of product recalls. */
  | { type: 'recalls' }
  /** Open the time editor for one service. */
  | { type: 'editTimes'; itemId: string }
  /** Open Add item with the purchase the accessory reminder was about. */
  | { type: 'openAccessory'; store: string; purchaseDate: string };

function responseKey(response: NativeNotificationResponse): string {
  return `${response.notification.request.identifier}|${response.actionIdentifier}|${response.notification.date ?? 0}`;
}

function alreadyHandled(key: string): boolean {
  try {
    return keyValueStore.getItemSync(HANDLED_KEY) === key;
  } catch {
    return false;
  }
}

function markHandled(key: string): void {
  try {
    keyValueStore.setItemSync(HANDLED_KEY, key);
  } catch {
    // Worst case a press is applied twice, and every press is safe to apply twice.
  }
}

/**
 * Acts on a tap or a button press on a reminder. The state it changes is saved in the database, and the
 * schedule follows from it, so it works the same from the open app and from a background task.
 * Never throws: a press that cannot be applied is reported as nothing to do.
 */
export async function handleReminderResponse(
  db: SQLiteDatabase,
  response: NativeNotificationResponse,
  defaultActionIdentifier: string,
  now: Date = new Date()
): Promise<ResponseOutcome> {
  const key = responseKey(response);
  if (alreadyHandled(key)) return { type: 'none' };

  const content = response.notification.request.content.data;
  if (content?.type === 'recall') {
    markHandled(key);
    // The recall list leaves a locked item out, so a Vault alert opens the item, which asks for the unlock.
    if (content.vault === true && typeof content.assetId === 'string') return { type: 'openAsset', assetId: content.assetId };
    return { type: 'recalls' };
  }
  if (content?.type === 'accessory') {
    markHandled(key);
    try {
      await clearAccessoryNudge(db);
    } catch (error) {
      console.error('Could not clear the accessory reminder', error);
    }
    return {
      type: 'openAccessory',
      store: typeof content.store === 'string' ? content.store : '',
      purchaseDate: typeof content.purchaseDate === 'string' ? content.purchaseDate : '',
    };
  }
  const data = stageData(content);
  const action = parseActionId(response.actionIdentifier, defaultActionIdentifier);
  const assetId = typeof content?.assetId === 'string' ? content.assetId : undefined;

  try {
    if (action.type === 'open' || !data) {
      markHandled(key);
      return assetId ? { type: 'openAsset', assetId } : { type: 'none' };
    }

    const item = await getMaintenanceItem(db, data.itemId);
    markHandled(key);
    // Finished or deleted since the reminder was set: there is nothing left to change.
    if (!item || item.completedDate !== undefined) return { type: 'none' };

    if (action.type === 'custom') return { type: 'editTimes', itemId: data.itemId };

    if (action.type === 'complete') {
      await completeMaintenance(db, data.itemId, {});
      return { type: 'none' };
    }

    const [schedule, overrides] = await Promise.all([getReminderSchedule(db), getReminderOverrides(db)]);
    const resolved = resolveSchedule(schedule, overrides[data.itemId]);
    await updateReminderOverride(db, data.itemId, (current) =>
      reduceOverride(current, action, {
        data,
        offsets: resolved.offsets,
        now,
        finalTime: timeForStage(resolved, data.final),
      })
    );
    return { type: 'none' };
  } catch (error) {
    // A button on a reminder set before its item went into the Vault.
    if (error instanceof VaultLockedError && assetId) return { type: 'openAsset', assetId };
    console.error('Could not apply the reminder action', error);
    return { type: 'none' };
  }
}

/**
 * Rebuilds the plan from the database and reconciles the phone with it. The open app does this reactively; a
 * background run has no screen to react, so it calls this after a button changes something.
 */
export async function syncRemindersFromDb(db: SQLiteDatabase, now: Date = new Date()): Promise<void> {
  if (!(await getRemindersEnabled(db))) return;
  const [assets, maintenance, schedule, overrides, warrantyLeads, accessoryNudge] = await Promise.all([
    listAssets(db),
    listMaintenance(db),
    getReminderSchedule(db),
    getReminderOverrides(db),
    getWarrantyReminderLeads(db),
    getAccessoryNudge(db),
  ]);
  const plan = buildReminderPlan({
    assets,
    maintenance,
    now,
    schedule,
    overrides,
    warrantyLeads,
    accessoryNudge,
    platform: Platform.OS === 'android' ? 'android' : 'ios',
  });
  await applyReminderPlan(plan);
}
