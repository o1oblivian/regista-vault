import { daysUntil } from '@/lib/dates';
import type { MaintenanceItem } from '@/types/asset';

import { getDueStatus } from './dueStatus';

export interface SmartAlert {
  item: MaintenanceItem;
  /** Negative when overdue. */
  daysUntilDue: number;
  isOverdue: boolean;
}

/**
 * Pending service records that are overdue or due inside the alert window, most urgent first
 * (the earliest due date, so the longest-overdue item leads).
 */
export function selectSmartAlerts(items: readonly MaintenanceItem[]): SmartAlert[] {
  return items
    .filter((item) => item.completedDate === undefined)
    .map((item) => ({ item, daysUntilDue: daysUntil(item.dueDate) }))
    .filter(({ daysUntilDue }) => getDueStatus(daysUntilDue) !== 'ok')
    .map(({ item, daysUntilDue }) => ({ item, daysUntilDue, isOverdue: daysUntilDue < 0 }))
    .sort((a, b) => a.daysUntilDue - b.daysUntilDue);
}

/** `Overdue by 13d`, `Due today` or `Due in 4d`. */
export function describeAlertTiming({ daysUntilDue }: Pick<SmartAlert, 'daysUntilDue'>): string {
  if (daysUntilDue < 0) return `overdue by ${Math.abs(daysUntilDue)}d`;
  if (daysUntilDue === 0) return 'due today';
  return `due in ${daysUntilDue}d`;
}
