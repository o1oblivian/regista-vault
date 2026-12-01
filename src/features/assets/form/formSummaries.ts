import { formatShortDate, isValidIsoDate } from '@/lib/dates';

import { RECORD_CLASS_LABELS } from '../../records/recordClass';
import type { AssetFormValues } from './formValues';

const NOTHING_YET = 'Optional';

function joined(parts: (string | false | undefined)[]): string {
  const present = parts.filter((part): part is string => typeof part === 'string' && part !== '');
  return present.length > 0 ? present.join(' · ') : NOTHING_YET;
}

/** One line for a closed form section, so the form can stay short without hiding what is already filled in. */
export function identitySummary(values: AssetFormValues): string {
  return joined([
    values.brand.trim(),
    values.modelNumber.trim(),
    values.serialNumber.trim() !== '' && `Serial ${values.serialNumber.trim()}`,
  ]);
}

export function warrantySummary(values: AssetFormValues): string {
  return isValidIsoDate(values.warrantyEndDate) ? `Ends ${formatShortDate(values.warrantyEndDate)}` : 'Pick an end date';
}

export function serviceSummary(values: AssetFormValues): string {
  const days = values.maintenanceIntervalDays.trim();
  return days === '' ? 'Not scheduled' : `Every ${days} days`;
}

export function filingSummary(values: AssetFormValues): string {
  return joined([
    values.store.trim(),
    values.gstPaid.trim() !== '' && `GST ${values.gstPaid.trim()}`,
    values.recordClass !== '' && RECORD_CLASS_LABELS[values.recordClass],
  ]);
}

export function specsSummary(values: AssetFormValues): string {
  const count = values.specs.filter((row) => row.key.trim() !== '' && row.value.trim() !== '').length;
  return count === 0 ? NOTHING_YET : `${count} added`;
}

export function proofSummary(values: AssetFormValues): string {
  const attached = [values.receiptUri !== '' && 'Receipt', values.warrantyCardUri !== '' && 'Warranty card'].filter(Boolean);
  return attached.length === 0 ? 'None attached yet' : attached.join(' · ');
}
