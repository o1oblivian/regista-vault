import type { AssetFormValues, FormErrors } from './formValues';

export const WIZARD_STEP_COUNT = 7;

export const WIZARD_TITLES = [
  'Name & photo',
  'Category',
  'Price & tax',
  'Purchase date & place',
  'Brand, model & source',
  'Warranty & upkeep',
  'Review',
] as const;

const STEP_FIELDS: (keyof AssetFormValues)[][] = [
  ['name'],
  ['category'],
  ['purchasePrice', 'gstPaid', 'taxRate', 'recordClass', 'workUsePct'],
  ['purchaseDate', 'location'],
  [],
  ['warrantyEndDate', 'maintenanceIntervalDays', 'nextServiceDate'],
  [],
];

export function errorsOnStep(errors: FormErrors, step: number): FormErrors {
  const picked: FormErrors = {};
  for (const field of STEP_FIELDS[step] ?? []) {
    if (errors[field]) picked[field] = errors[field];
  }
  return picked;
}

/** The earliest step that still has something to fix, so Back can land on it before save. */
export function firstStepWithErrors(errors: FormErrors): number | undefined {
  for (let step = 0; step < WIZARD_STEP_COUNT; step += 1) {
    if (Object.keys(errorsOnStep(errors, step)).length > 0) return step;
  }
  return undefined;
}
