import { describeServiceWhen } from '@/domain/reminders/reminderSchedule';
import { RECORD_CLASS_LABELS, parseWorkUse } from '@/domain/records/recordClass';
import { taxRegionFor } from '@/domain/tax/taxRegions';
import { formatShortDate, isValidIsoDate } from '@/lib/dates';

import { usesBusinessShare, type AssetFormValues } from './formValues';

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
  const end = isValidIsoDate(values.warrantyEndDate) ? `Ends ${formatShortDate(values.warrantyEndDate)}` : 'Pick an end date';
  return values.extendedWarranty ? `${end} · Extended` : end;
}

export function serviceSummary(values: AssetFormValues): string {
  const days = values.maintenanceIntervalDays.trim();
  const when = isValidIsoDate(values.nextServiceDate) ? describeServiceWhen(values.nextServiceDate, values.nextServiceTime) : '';
  if (days === '' && when === '') return 'Not scheduled';
  if (days === '') return when;
  if (when === '') return `Every ${days} days`;
  return `Every ${days} days · ${when}`;
}

/** The tax lines and the filing, in one line. A record is always filed, so an unchosen file is named, not hidden. */
export function filingSummary(values: AssetFormValues): string {
  const tax = taxRegionFor(values.taxRegion === '' ? values.currency : values.taxRegion).name;
  const share = usesBusinessShare(values) ? parseWorkUse(values.workUsePct) : null;
  return joined([
    values.priceTax === 'included' && `${tax} included`,
    values.priceTax === 'extra' && `${tax} on top`,
    values.priceTax === 'hidden' && `${tax} not shown`,
    values.gstPaid.trim() !== '' && `${tax} ${values.gstPaid.trim()}`,
    values.taxClaimable && (share === null ? 'Claimable' : `Claimable ${share}%`),
    values.recordClass === '' ? 'Choose how to file' : RECORD_CLASS_LABELS[values.recordClass],
  ]);
}

export function claimValuesSummary(values: AssetFormValues): string {
  return joined([
    values.replacementValue.trim() !== '' && `Replace ${values.replacementValue.trim()}`,
    values.actualCashValue.trim() !== '' && `Worth ${values.actualCashValue.trim()}`,
  ]);
}

/** Tax, filing, and insurance values as one closed line. Blank insurance values stay off the line. */
export function taxAndClaimSummary(values: AssetFormValues): string {
  const claim = claimValuesSummary(values);
  const filing = filingSummary(values);
  return claim === NOTHING_YET ? filing : `${filing} · ${claim}`;
}

export function specsSummary(values: AssetFormValues): string {
  const count = values.specs.filter((row) => row.key.trim() !== '' && row.value.trim() !== '').length;
  return count === 0 ? NOTHING_YET : `${count} added`;
}

export function proofSummary(values: AssetFormValues): string {
  const attached = [values.receiptUri !== '' && 'Receipt', values.warrantyCardUri !== '' && 'Warranty card'].filter(Boolean);
  return attached.length === 0 ? 'None attached yet' : attached.join(' · ');
}
