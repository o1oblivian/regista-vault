import { DEFAULT_LOCATIONS } from '@/features/catalog/logic/defaultLocations';
import type { AssetCategory } from '@/types/asset';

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
 * the owner to correct (the item's page asks for it next), the date is today, the warranty its usual first year.
 */
export function quickSaveValues(
  values: AssetFormValues,
  options: { category: AssetCategory; commercial: boolean }
): AssetFormValues {
  const { category, commercial } = options;
  return {
    ...values,
    category,
    recordClass: values.recordClass !== '' ? values.recordClass : commercial ? 'work' : 'personal',
    location: values.location.trim() !== '' ? values.location : DEFAULT_LOCATIONS[category],
    purchasePrice: values.purchasePrice.trim() !== '' ? values.purchasePrice : '0',
  };
}

/** Said under the button, so it is plain what Quick Save fills in and what it leaves for the next screen. */
export function quickSaveNote(commercial: boolean): string {
  return `Filed as ${commercial ? 'Work' : 'Personal'}, dated today, no price. Add the receipt and warranty next.`;
}
