import { daysUntil } from '@/lib/dates';
import type { Asset } from '@/types/asset';

/** Items due within this many days (or overdue) count as active alerts and show amber. */
export const ALERT_WINDOW_DAYS = 30;

export type DueStatus = 'overdue' | 'soon' | 'ok';

export function getDueStatus(daysUntilDue: number): DueStatus {
  if (daysUntilDue < 0) return 'overdue';
  return daysUntilDue <= ALERT_WINDOW_DAYS ? 'soon' : 'ok';
}

export function isAlertDue(asset: Pick<Asset, 'nextServiceDate'>): boolean {
  return asset.nextServiceDate !== undefined && getDueStatus(daysUntil(asset.nextServiceDate)) !== 'ok';
}
