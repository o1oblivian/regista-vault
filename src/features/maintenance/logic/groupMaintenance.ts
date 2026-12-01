import { ALERT_WINDOW_DAYS } from '@/features/assets/logic/dueStatus';
import { daysBetweenIso, daysUntil } from '@/lib/dates';
import type { MaintenanceItem } from '@/types/asset';

export interface MaintenanceSection {
  key: 'overdue' | 'upcoming' | 'completed';
  title: string;
  data: MaintenanceItem[];
}

const RECENT_COMPLETED_LIMIT = 10;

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

/** Splits a repository-ordered list into Overdue, Upcoming and recent Completed sections, omitting empty ones. */
export function groupMaintenance(items: readonly MaintenanceItem[]): MaintenanceSection[] {
  const sections: MaintenanceSection[] = [
    { key: 'overdue', title: 'Overdue', data: items.filter((item) => item.isOverdue) },
    { key: 'upcoming', title: 'Upcoming', data: items.filter((item) => !item.completedDate && !item.isOverdue) },
    {
      key: 'completed',
      title: 'Recently completed',
      data: items.filter((item) => item.completedDate).slice(0, RECENT_COMPLETED_LIMIT),
    },
  ];
  return sections.filter((section) => section.data.length > 0);
}

export interface MaintenancePanelCopy {
  headline: string;
  caption: string;
}

/** How long until (or since) a due date, in the same words the alert ribbon uses. */
function timing(days: number): string {
  if (days < 0) return `overdue by ${Math.abs(days)}d`;
  if (days === 0) return 'due today';
  return `due in ${days}d`;
}

/**
 * The words for the Maintenance hero: how many tasks need attention, and what comes next. `today` is passed
 * in so the sentence is reproducible.
 */
export function describeMaintenancePanel(
  items: readonly MaintenanceItem[],
  summary: MaintenanceSummary,
  today: string
): MaintenancePanelCopy {
  const attention = summary.overdue + summary.dueSoon;
  const headline = attention === 0 ? 'All up to date' : `${attention} ${attention === 1 ? 'needs' : 'need'} attention`;

  const next = items
    .filter((item) => !item.completedDate)
    .map((item) => ({ item, days: daysBetweenIso(today, item.dueDate) }))
    .sort((a, b) => a.days - b.days)[0];

  if (next) {
    return { headline, caption: `Next up: ${next.item.assetName}, ${next.item.title}, ${timing(next.days)}.` };
  }
  return {
    headline,
    caption:
      summary.completed > 0
        ? 'Nothing is due. Everything scheduled has been looked after.'
        : 'Set a service interval on an item and it will be tracked here.',
  };
}