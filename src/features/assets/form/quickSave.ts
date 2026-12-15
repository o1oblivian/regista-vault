import { RECORD_CLASS_LABELS } from '@/domain/records/recordClass';
import { DEFAULT_LOCATIONS } from '@/features/catalog/logic/defaultLocations';
import type { AssetCategory, RecordClass } from '@/types/asset';

import type { CategorySuggestion } from '../categorySuggestions';
import type { AssetFormValues } from './formValues';

/**
 * The category Quick Save would file this item under: the one already chosen, else the one the form is clear about
 * (the same clear suggestion that is filled in when the name step is left), and only if the plan allows it.
 * `undefined` means Quick Save is not offered and the steps are the way forward.
 */
export function quickSaveCategory(
  values: Pick<AssetFormValues, 'category'>,
  suggestions: readonly CategorySuggestion[],
  allowed: readonly AssetCategory[]
): AssetCategory | undefined {
  const top = suggestions[0];
  const category = values.category !== '' ? values.category : top?.best ? top.category : undefined;
  return category !== undefined && allowed.includes(category) ? category : undefined;
}

/**
 * The form as Quick Save saves it: what a scan or search filled in stays, and each required field the later steps
 * would have asked for gets the same default those steps start from. Nothing is invented: the price is left at 0 for
 * the owner to fill in (the setup screen right after the save asks for it, and moves the warranty with the date they
 * give), the date is today, the warranty its usual first year.
 */
export function quickSaveValues(
  values: AssetFormValues,
  options: { category: AssetCategory; commercial: boolean }
): AssetFormValues {
  const { category, commercial } = options;
  return {
    ...values,
    category,
    recordClass: quickSaveFiling(values, commercial),
    location: values.location.trim() !== '' ? values.location : DEFAULT_LOCATIONS[category],
    purchasePrice: values.purchasePrice.trim() !== '' ? values.purchasePrice : '0',
  };
}

/** How Quick Save files an item when nothing has been chosen: Work on a Commercial plan, otherwise Personal. */
export function quickSaveFiling(values: Pick<AssetFormValues, 'recordClass'>, commercial: boolean): RecordClass {
  return values.recordClass !== '' ? values.recordClass : commercial ? 'work' : 'personal';
}

/** Said beside the button, so it is plain what Quick Save fills in and what it leaves for the next screen. */
export function quickSaveNote(filedAs: RecordClass): string {
  return `Filed as ${RECORD_CLASS_LABELS[filedAs]}, dated today, no price yet. Add the price and receipt next.`;
}
