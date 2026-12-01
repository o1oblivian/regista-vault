import { ToneBadge } from '@/components/ToneBadge';
import { daysUntil } from '@/lib/dates';

import { describeWarranty } from '../logic/warrantyCountdown';

/** Warranty countdown pill: green while covered, amber in the last 90 days, red once lapsed. */
export function WarrantyBadge({ warrantyEndDate }: { warrantyEndDate: string }) {
  const { label, tone } = describeWarranty(daysUntil(warrantyEndDate));
  return <ToneBadge label={label} tone={tone} />;
}
