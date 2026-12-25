import { CONFIDENT_SCORE, findAssets, singleConfidentMatch } from '@/features/find/findAssets';
import type { Asset } from '@/types/asset';

import { labelHasIdentity, parseLabelText } from './label/labelText';
import { withQrDisplayName } from './qrDisplay';
import { paramsForNewItem } from './scanForm';
import { withScanIdentifier } from './scanIdentifier';
import { linkToConfirm, type LinkToConfirm } from './scanLinks';
import { resolveScanOnce } from './scanMemo';
import { pageUrlForScan } from './scanPage';
import { LOCAL_SCAN_DEPS } from './scanResolution';
import { type ResolvedScan, type ScanDeps } from './scanTypes';
import { judgeScan, type ScanVerdict } from './scanVerdict';
import { webCaptureForScan } from './scanWebFallback';
import { scanRouteKind, type ScanRouteKind } from './scannedCode';

/**
 * Where a scan goes, with no screen, router or dialog in it: those are handed in. That keeps the rules that matter
 * (what is a product, what is asked first, what is never fetched) testable without a phone.
 */

export interface ScanNavigator {
  openAsset: (id: string) => void;
  openVerify: (link: { id: string; hash: string }) => void;
  openNewItem: (params: Record<string, string>) => void;
  openFindOnline: (params: Record<string, string>) => void;
}

export interface OwnedMatch {
  /** The best match. */
  asset: Asset;
  /** How many more items match the same product. */
  others: number;
}

export interface ScanPrompts {
  /** Whether this address may be fetched and opened. A dismissed prompt is a no. */
  confirmLink: (link: LinkToConfirm) => Promise<boolean>;
  /** The person already has this product: open it, add another, or leave. */
  chooseOwned: (owned: OwnedMatch) => Promise<'open' | 'add' | 'cancel'>;
  /** A scan was set aside, and why. */
  notify: (title: string, message: string) => void;
}

export interface ScanRouteEnv {
  nav: ScanNavigator;
  prompts: ScanPrompts;
  /** True when this build can read label text. */
  ocrAvailable: () => boolean;
  /** Replaced in tests. */
  resolve?: typeof resolveScanOnce;
}

export interface ScanRouteInput {
  code: string;
  assets: readonly Asset[];
  stillCurrent?: () => boolean;
  label?: string;
  labelProblem?: string;
  deps?: ScanDeps;
  symbol?: ScanRouteKind;
  companionUrl?: string;
}

export type ScanRouteOutcome =
  | 'ignored'
  | 'verify'
  | 'rejected'
  | 'opened-asset'
  | 'declined'
  | 'find-online'
  | 'new-item';

export const NOT_A_PRODUCT_TITLE = 'Not a product code';

/** Asks about each site once per scan: the QR's own address and the page opened for it are usually one host. */
function linkGate(prompts: ScanPrompts): (address: string) => Promise<boolean> {
  const decided = new Map<string, boolean>();
  return async (address) => {
    const link = linkToConfirm(address);
    if (!link) return true;
    const known = decided.get(link.host);
    if (known !== undefined) return known;
    const allowed = await prompts.confirmLink(link);
    decided.set(link.host, allowed);
    return allowed;
  };
}

/**
 * One path for every barcode and QR button.
 *
 * - A Regista dossier's QR opens the verify screen. A Wi-Fi, sign-in, contact or other non-product code is set aside
 *   with a sentence saying so, unless the label read beside it names the item, in which case the label is used alone.
 * - A serial this account already has opens that item. A product it already has (same barcode, or same model) asks
 *   whether to open it or add another.
 * - A web link is fetched, and opened in the browser, only after the person says so, unless it is a maker's own
 *   registration host. Declining still opens the form, with whatever the code itself said.
 * - A 1D code that is not a product number is never looked up as a product. It is kept as a "Label code" spec: Serial is
 *   filled only from a serial printed and labelled on the plate.
 * - Step 1 opens only when the scan already has a product name or model and a photo. Anything less opens Find it online.
 *   A 1D miss searches `"<barcode>" OR <barcode> product` plus the label text. A QR that is a web address opens that
 *   exact URL. Structured QR text is parsed into the form and is never searched raw.
 */
export async function routeScan(input: ScanRouteInput, env: ScanRouteEnv): Promise<ScanRouteOutcome> {
  const { assets, symbol, companionUrl, labelProblem } = input;
  const stillCurrent = input.stillCurrent ?? (() => true);
  const deps = input.deps ?? LOCAL_SCAN_DEPS;
  const resolve = env.resolve ?? resolveScanOnce;
  const printed = input.label?.trim() ?? '';
  let text = input.code.trim();
  if ((text === '' && printed === '') || !stillCurrent()) return 'ignored';

  const verdict: ScanVerdict = text === '' ? { kind: 'product' } : judgeScan(text);
  if (verdict.kind === 'verify') {
    env.nav.openVerify({ id: verdict.id, hash: verdict.hash });
    return 'verify';
  }
  if (verdict.kind === 'reject') {
    // A router's box carries a Wi-Fi sticker beside its serial plate. The label still names the item.
    if (printed !== '' && labelHasIdentity(parseLabelText(printed))) {
      text = '';
    } else {
      env.prompts.notify(NOT_A_PRODUCT_TITLE, verdict.message);
      return 'rejected';
    }
  }

  const owned = text === '' ? [] : findAssets(assets, text);
  const unit = singleConfidentMatch(owned.filter((match) => match.reason === 'serial' || match.reason === 'serial-in-code'));
  if (unit) {
    env.nav.openAsset(unit.id);
    return 'opened-asset';
  }
  const sameProduct = owned.filter((match) => match.score >= CONFIDENT_SCORE && (match.reason === 'barcode' || match.reason === 'model'));
  const first = sameProduct[0];
  if (first) {
    const choice = await env.prompts.chooseOwned({ asset: first.asset, others: sameProduct.length - 1 });
    if (!stillCurrent()) return 'ignored';
    if (choice === 'cancel') return 'declined';
    if (choice === 'open') {
      env.nav.openAsset(first.asset.id);
      return 'opened-asset';
    }
  }

  const kind = symbol ?? scanRouteKind(undefined, text);
  // A serial printed as bars names this unit. It is not looked up, and the form is not told to look it up again.
  const identifier = kind === 'identifier' ? text : '';
  const lookupText = identifier === '' ? text : '';

  const mayOpen = linkGate(env.prompts);
  const target = lookupText === '' ? undefined : pageUrlForScan(lookupText);
  const mayFetch = target === undefined ? true : await mayOpen(target);
  if (!stillCurrent()) return 'ignored';
  const lookupDeps: ScanDeps = mayFetch ? deps : { ...deps, fetchPage: async () => null };

  const resolved = await resolve(lookupText, lookupDeps, printed).catch((): ResolvedScan => ({ specs: [] }));
  if (!stillCurrent()) return 'ignored';

  const named = kind === 'qr' && lookupText !== '' ? withQrDisplayName(lookupText, resolved) : resolved;
  const placed = identifier === '' ? named : withScanIdentifier(named, identifier, printed);
  const params = paramsForNewItem(placed, lookupText, printed);
  if (labelProblem) params.labelProblem = labelProblem;

  const forCapture = { ...placed, ocrAvailable: env.ocrAvailable() || printed !== '' };
  let capture = webCaptureForScan(forCapture, lookupText, kind, companionUrl);
  if (capture && !(await mayOpen(capture.address))) {
    // A pack's own link was declined. The barcode can still be searched for, which opens no address of its own.
    capture = companionUrl && kind !== 'qr' ? webCaptureForScan(forCapture, lookupText, kind, undefined) : null;
    if (capture && !(await mayOpen(capture.address))) capture = null;
  }
  if (!stillCurrent()) return 'ignored';
  if (capture) {
    env.nav.openFindOnline({ q: capture.address, photoQuery: capture.query, ...params });
    return 'find-online';
  }
  env.nav.openNewItem(params);
  return 'new-item';
}
