import { router } from 'expo-router';

import type { Asset } from '@/types/asset';

import { routeScan, type ScanNavigator } from './routeScanCore';
import { labelOcrAvailable } from './sampleLabel';
import { alertPrompts } from './scanPrompts';
import { LOCAL_SCAN_DEPS } from './scanResolution';
import { type ScanDeps } from './scanTypes';
import type { ScanRouteKind } from './scannedCode';

const navigator: ScanNavigator = {
  openAsset: (id) => router.push({ pathname: '/asset/[id]', params: { id } }),
  openVerify: ({ id, hash }) => router.push({ pathname: '/verify', params: { d: id, h: hash } }),
  openNewItem: (params) => router.push({ pathname: '/asset/new', params }),
  openFindOnline: (params) => router.push({ pathname: '/find-online', params }),
};

/**
 * One path for every barcode and QR button. The rules live in `routeScan` (`routeScanCore.ts`); this binds them to the
 * app's router and dialogs.
 *
 * `label` is the text read from the product's printed label in the same scan. It travels with the code, so a code the
 * catalogs do not know still fills the brand, model and serial the label printed. `labelProblem` is why the label gave
 * nothing usable, when it did not. Pass `scanDeps` so a product filed here before, and the catalogs, are asked before
 * the browser step. Without them only the code itself is known. `companionUrl` is a QR seen beside the barcode.
 */
export async function routeScannedCode(
  code: string,
  assets: readonly Asset[],
  stillCurrent: () => boolean = () => true,
  label?: string,
  labelProblem?: string,
  deps: ScanDeps = LOCAL_SCAN_DEPS,
  symbol?: ScanRouteKind,
  companionUrl?: string
): Promise<void> {
  await routeScan(
    { code, assets, stillCurrent, label, labelProblem, deps, symbol, companionUrl },
    { nav: navigator, prompts: alertPrompts, ocrAvailable: labelOcrAvailable }
  );
}
