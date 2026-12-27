import { WORK_SPEC } from '@/domain/assets/workRecord';
import { isPackClass } from '@/domain/records/recordClass';
import { sameKey } from '@/features/assets/categoryFields';

import type { AssetFormValues, SpecRow } from './formValues';

/** Category details that stay under "More details" unless they already hold a value or autofill confirmed one. */
export const SECONDARY_FIELD_KEYS = ['Colour', 'Size', 'Material', 'Compatible with'] as const;

export function isSecondaryFieldKey(key: string): boolean {
  return SECONDARY_FIELD_KEYS.some((candidate) => sameKey(candidate, key));
}

const SECONDARY_FACTS = new Set(['colour', 'size', 'compatibleWith']);
const SCHEDULE_SPECS: readonly string[] = [
  WORK_SPEC.calibrationEvery,
  WORK_SPEC.calibrationDue,
  WORK_SPEC.inspectionEvery,
  WORK_SPEC.inspectionDue,
];

/**
 * Whether "More details" opens on its own: a secondary detail already has a value, or autofill stated a confirmed
 * colour, size or compatibility. Inferred hints alone do not open it.
 */
export function shouldShowMoreDetails(input: {
  specs: readonly SpecRow[];
  filled?: readonly { key: string; inferred?: boolean }[];
}): boolean {
  if ((input.filled ?? []).some((entry) => !entry.inferred && SECONDARY_FACTS.has(entry.key))) return true;
  return input.specs.some((row) => row.key.trim() !== '' && row.value.trim() !== '' && isSecondaryFieldKey(row.key));
}

/** Tax claim and business-use controls only appear for Work / School records or one already marked claimable. */
export function showsTaxClaimFields(values: Pick<AssetFormValues, 'recordClass' | 'taxClaimable'>): boolean {
  return isPackClass(values.recordClass) || values.taxClaimable;
}

/** Warranty provider, extended cover and calibration/inspection cadence start open only when they hold something. */
export function warrantyAdvancedOpen(
  values: Pick<AssetFormValues, 'recordClass' | 'warrantyProvider' | 'extendedWarranty' | 'specs'>
): boolean {
  if (values.warrantyProvider.trim() !== '' || values.extendedWarranty) return true;
  const hasSchedule = values.specs.some(
    (row) => row.value.trim() !== '' && SCHEDULE_SPECS.some((key) => sameKey(key, row.key))
  );
  return values.recordClass === 'work' && hasSchedule;
}

/** True when an existing form already has a trade/calibration or inspection spec row with a value. */
export function hasScheduleSpecs(specs: readonly SpecRow[]): boolean {
  return specs.some((row) => row.value.trim() !== '' && SCHEDULE_SPECS.some((key) => sameKey(key, row.key)));
}
