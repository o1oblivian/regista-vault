import { router } from 'expo-router';

import { withQrDisplayName } from '@/features/catalog/online/qrPayload';
import { webCaptureForScan } from '@/features/catalog/online/scanWebFallback';
import { LOCAL_SCAN_DEPS, paramsForNewItem, resolveScan, type ResolvedScan, type ScanDeps } from '@/features/catalog/online/scanResolution';
import { scanRouteKind, type ScanRouteKind } from '@/features/catalog/online/scannedCode';
import { findAssets, singleConfidentMatch } from '@/features/find/findAssets';
import { labelOcrAvailable } from '@/features/intake/sampleLabel';
import { haptics } from '@/lib/haptics';
import type { Asset } from '@/types/asset';

/**
 * One path for every barcode and QR button. A code this account already has opens that item.
 * Step 1 opens only when the scan already has a product name or model and a photo. Anything less opens
 * Find it online. A 1D miss searches `"<barcode>" OR <barcode> product` plus the label text. A QR that is
 * a web address opens that exact URL. Structured QR text is parsed into the form and is never searched raw.
 * `companionUrl` is a QR seen beside the barcode. It is used when it is a product page, or when the lookup misses.
 *
 * `label` is the text read from the product's printed label in the same scan. It travels with the code, so a
 * code the catalogs do not know still fills the brand, model and serial the label printed. `labelProblem` is
 * why the label gave nothing usable, when it did not. Pass `scanDeps` so a product filed here before, and
 * the catalogs, are asked before the browser step. Without them only the code itself is known.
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
  const resolved = await resolveScan(text, deps, printed).catch((): ResolvedScan => ({ specs: [] }));
  if (!stillCurrent()) return;
  haptics.success();
  const kind = symbol ?? scanRouteKind(undefined, text);
  const named = kind === 'qr' && text !== '' ? withQrDisplayName(text, resolved) : resolved;
  const params = paramsForNewItem(named, text, printed);
  if (labelProblem) params.labelProblem = labelProblem;
  const capture = webCaptureForScan({ ...named, ocrAvailable: labelOcrAvailable() || printed !== '' }, text, kind, companionUrl);
  if (capture) {
    router.push({
      pathname: '/find-online',
      params: { q: capture.address, photoQuery: capture.query, ...params },
    });
    return;
  }
  router.push({ pathname: '/asset/new', params });
}
