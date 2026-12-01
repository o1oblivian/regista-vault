import { ToneBadge } from '@/components/ToneBadge';
import { daysUntil } from '@/lib/dates';

import { getDueStatus } from '../logic/dueStatus';

function describeDue(daysUntilDue: number): string {
  if (daysUntilDue < 0) return `Overdue ${Math.abs(daysUntilDue)}d`;
  if (daysUntilDue === 0) return 'Due today';
  return `Due in ${daysUntilDue}d`;
}

/** Alert pill: red when overdue, amber when due soon. Renders nothing when nothing is pending. */
export function DueChip({ nextServiceDate }: { nextServiceDate: string | undefined }) {
  if (nextServiceDate === undefined) return null;

  const daysUntilDue = daysUntil(nextServiceDate);
  const status = getDueStatus(daysUntilDue);
  if (status === 'ok') return null;

  return <ToneBadge label={describeDue(daysUntilDue)} tone={status === 'overdue' ? 'danger' : 'warning'} />;
}
