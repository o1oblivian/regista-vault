/** Spec names a Work / Business item uses for the register, the tax export and the service schedule. */
export const WORK_SPEC = {
  assetTag: 'Asset tag',
  assigned: 'Assigned to',
  abn: 'Supplier ABN',
  invoice: 'Invoice number',
  depreciation: 'Depreciation',
  calibrationDue: 'Calibration due',
  calibrationEvery: 'Calibration every',
  inspectionDue: 'Inspection due',
  inspectionEvery: 'Inspection every',
} as const;

/** Labels the owner can put on a work item. Blank means the export uses the threshold test. */
export const DEPRECIATION_CHOICES = ['Write-off', 'Depreciating asset', 'Not a deduction'] as const;
export type DepreciationChoice = (typeof DEPRECIATION_CHOICES)[number];

export const CALIBRATION_TITLE = 'Calibration';
export const INSPECTION_TITLE = 'Inspection';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function flat(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}

/** The spec value for a key, compared loosely so "Asset tag" and "asset tag" are the same. */
export function workSpec(specs: Record<string, string> | undefined, key: string): string {
  if (!specs) return '';
  const wanted = flat(key);
  const found = Object.entries(specs).find(([name]) => flat(name) === wanted);
  return found?.[1]?.trim() ?? '';
}

/**
 * A due date the owner set. `null` when the spec was never written, so a reminder logged another way is left alone.
 * `undefined` when they cleared it.
 */
export function workDue(specs: Record<string, string> | undefined, key: string): string | null | undefined {
  if (!specs) return null;
  const wanted = flat(key);
  const found = Object.entries(specs).find(([name]) => flat(name) === wanted);
  if (!found) return null;
  const value = found[1].trim();
  return ISO_DATE.test(value) ? value : undefined;
}

/** A whole number of days from a spec, or null when it is blank or not a count. */
export function workEvery(specs: Record<string, string> | undefined, key: string): number | null {
  const text = workSpec(specs, key);
  if (!/^[1-9]\d{0,3}$/.test(text)) return null;
  const days = Number(text);
  return days >= 1 && days <= 3650 ? days : null;
}
