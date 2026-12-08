import { categoryAllowed, type AccountType } from '@/features/account/accountType';
import { applyResolvedScan, type ResolvedScan } from '@/features/catalog/online/scanResolution';
import type { AssetCategory } from '@/types/asset';

import type { AssetFormState } from './useAssetForm';

/** Writes a scan into the open form. A name, price or photo the person already set is left alone. */
export function applyScanToForm(
  form: Pick<AssetFormState, 'current' | 'setMany'>,
  scan: ResolvedScan,
  account: AccountType,
  kept: AssetCategory | ''
): void {
  const next = applyResolvedScan(form.current(), scan);
  const category = categoryAllowed(account, next.category, kept) ? next.category : form.current().category;
  form.setMany({ ...next, category });
}
