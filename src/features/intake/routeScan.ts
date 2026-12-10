import { router } from 'expo-router';

import { LOCAL_SCAN_DEPS, paramsForNewItem, resolveScan } from '@/features/catalog/online/scanResolution';
import { findAssets, singleConfidentMatch } from '@/features/find/findAssets';
import { haptics } from '@/lib/haptics';
import type { Asset } from '@/types/asset';

/**
 * One path for every barcode and QR button. A code this account already has opens that item.
 * Anything else opens Add item, which runs the same product lookup and saves the product photo.
 *
 * `label` is the text read from the product's printed label in the same scan. It travels to Add item with the
 * code, so a code the catalogs do not know still fills the brand, model and serial the label printed. A scan
 * with only a label (no code could be read) opens Add item the same way. `labelProblem` is why the label gave
 * nothing usable, when it did not; Add item shows it so a blank field is explained.
 */
export function routeScannedCode(
  code: string,
  assets: readonly Asset[],
  stillCurrent: () => boolean = () => true,
  label?: string,
  labelProblem?: string
): void {
  const text = code.trim();
  const printed = label?.trim() ?? '';
  if ((text === '' && printed === '') || !stillCurrent()) return;
  const exact = text === '' ? null : singleConfidentMatch(findAssets(assets, text));
  if (exact) {
    if (!stillCurrent()) return;
    haptics.success();
    router.push({ pathname: '/asset/[id]', params: { id: exact.id } });
    return;
  }
  void resolveScan(text, LOCAL_SCAN_DEPS, printed).then((resolved) => {
    if (!stillCurrent()) return;
    haptics.success();
    const params = paramsForNewItem(resolved, text, printed);
    if (labelProblem) params.labelProblem = labelProblem;
    router.push({ pathname: '/asset/new', params });
  });
}
