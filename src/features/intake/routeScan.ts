import { router } from 'expo-router';

import { LOCAL_SCAN_DEPS, paramsForNewItem, resolveScan } from '@/features/catalog/online/scanResolution';
import { findAssets, singleConfidentMatch } from '@/features/find/findAssets';
import { haptics } from '@/lib/haptics';
import type { Asset } from '@/types/asset';

/**
 * One path for every barcode and QR button. A code this account already has opens that item.
 * Anything else opens Add item, which runs the same product lookup and saves the product photo.
 */
export function routeScannedCode(code: string, assets: readonly Asset[], stillCurrent: () => boolean = () => true): void {
  const text = code.trim();
  if (text === '' || !stillCurrent()) return;
  const exact = singleConfidentMatch(findAssets(assets, text));
  if (exact) {
    if (!stillCurrent()) return;
    haptics.success();
    router.push({ pathname: '/asset/[id]', params: { id: exact.id } });
    return;
  }
  void resolveScan(text, LOCAL_SCAN_DEPS).then((resolved) => {
    if (!stillCurrent()) return;
    haptics.success();
    router.push({ pathname: '/asset/new', params: paramsForNewItem(resolved, text) });
  });
}
