import { ALERT_WINDOW_DAYS } from '@/features/assets/logic/dueStatus';
import { daysBetweenIso, daysUntil } from '@/lib/dates';
import type { MaintenanceItem } from '@/types/asset';

export interface MaintenanceSection {
  key: 'overdue' | 'today' | 'upcoming' | 'completed';
  title: string;
  data: MaintenanceItem[];
}

export type MaintenanceQueue = 'open' | 'completed';

export interface MaintenanceSummary {
  overdue: number;
  dueSoon: number;
  completed: number;
}

export function summarizeMaintenance(items: readonly MaintenanceItem[]): MaintenanceSummary {
  const pending = items.filter((item) => !item.completedDate);
  return {
    overdue: pending.filter((item) => item.isOverdue).length,
    dueSoon: pending.filter((item) => !item.isOverdue && daysUntil(item.dueDate) <= ALERT_WINDOW_DAYS).length,
    completed: items.length - pending.length,
  };
}

/**
 * Open tasks split into Overdue, Due today and Upcoming. Completed is the log, newest first, and is not mixed in.
 * Empty groups are left out. `today` is passed in so the split is reproducible.
 */
export function groupMaintenance(items: readonly MaintenanceItem[], queue: MaintenanceQueue, today: string): MaintenanceSection[] {
  if (queue === 'completed') {
    const data = items.filter((item) => item.completedDate);
    return data.length === 0 ? [] : [{ key: 'completed', title: 'Completed', data }];
  }
  const pending = items.filter((item) => !item.completedDate);
  const sections: MaintenanceSection[] = [
    { key: 'overdue', title: 'Overdue', data: pending.filter((item) => item.dueDate < today) },
    { key: 'today', title: 'Due today', data: pending.filter((item) => item.dueDate === today) },
    { key: 'upcoming', title: 'Upcoming', data: pending.filter((item) => item.dueDate > today) },
  ];
  return sections.filter((section) => section.data.length > 0);
}

export interface MaintenancePanelCopy {
  headline: string;
  caption: string;
}

export type MaintenanceTranslator = (key: string, options?: Record<string, string | number>) => string;

/** How long until (or since) a due date, in the same words the alert ribbon uses. */
function timing(days: number, translate?: MaintenanceTranslator): string {
  if (days < 0) {
    return translate ? translate('maintenance.panelOverdueBy', { days: Math.abs(days) }) : `overdue by ${Math.abs(days)}d`;
  }
  if (days === 0) return translate ? translate('maintenance.panelDueToday') : 'due today';
  return translate ? translate('maintenance.panelDueIn', { days }) : `due in ${days}d`;
}

/**
 * The words for the Maintenance hero: how many tasks need attention, and what comes next. `today` is passed
 * in so the sentence is reproducible.
 */
export function describeMaintenancePanel(
  items: readonly MaintenanceItem[],
  summary: MaintenanceSummary,
  today: string,
  translate?: MaintenanceTranslator
): MaintenancePanelCopy {
  const attention = summary.overdue + summary.dueSoon;
  const headline =
    attention === 0
      ? translate
        ? translate('maintenance.panelHeadlineAll')
        : 'All up to date'
      : translate
        ? translate(attention === 1 ? 'maintenance.panelHeadlineOne' : 'maintenance.panelHeadlineMany', { count: attention })
        : `${attention} ${attention === 1 ? 'needs' : 'need'} attention`;

  const next = items
    .filter((item) => !item.completedDate)
    .map((item) => ({ item, days: daysBetweenIso(today, item.dueDate) }))
    .sort((a, b) => a.days - b.days)[0];

  if (next) {
    return {
      headline,
      caption: translate
        ? translate('maintenance.panelNextUp', {
            asset: next.item.assetName,
            title: next.item.title,
            when: timing(next.days, translate),
          })
        : `Next up: ${next.item.assetName}, ${next.item.title}, ${timing(next.days)}.`,
    };
  }
  return {
    headline,
    caption: translate
      ? translate(
          summary.completed > 0 ? 'maintenance.panelNothingDueDone' : 'maintenance.panelNothingDueEmpty'
        )
      : summary.completed > 0
        ? 'Nothing is due. Everything scheduled has been looked after.'
        : 'Set a service interval on an item and it will be tracked here.',
  };
}