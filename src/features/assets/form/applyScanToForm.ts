import { categoryAllowed, type AccountType } from '@/domain/account/accountType';
import { applyResolvedScan, guardScan } from '@/features/scan/scanForm';
import { type ResolvedScan } from '@/features/scan/scanTypes';
import { downloadPhotoOrKeepUrl } from '@/lib/mediaStorage';
import type { AssetCategory } from '@/types/asset';

import type { AssetFormState } from './useAssetForm';

/** Downloads a catalog photo onto this phone so the item keeps it after the link goes away. */
export async function withStoredScanPhoto(scan: ResolvedScan): Promise<ResolvedScan> {
  const photo = scan.photo?.trim() ?? '';
  if (!/^https?:\/\//i.test(photo)) return scan;
  try {
    const stored = await downloadPhotoOrKeepUrl(photo);
    return stored && stored !== photo ? { ...scan, photo: stored } : scan;
  } catch {
    return scan;
  }
}

/** Writes a scan into the open form. A name, price or photo the person already set is left alone. */
export function applyScanToForm(
  form: Pick<AssetFormState, 'current' | 'setMany'>,
  scan: ResolvedScan,
  account: AccountType,
  kept: AssetCategory | '',
  read: { source: string; labelText: string }
): void {
  const next = applyResolvedScan(form.current(), guardScan(scan, read.source, read.labelText));
  const category = categoryAllowed(account, next.category, kept) ? next.category : form.current().category;
  form.setMany({ ...next, category });
}
