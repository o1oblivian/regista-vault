/**
 * The web page a scanned code points at: which pages are worth fetching, and what a known maker site already tells us.
 */

import { type CatalogQuery } from '@/features/catalog/online/icecat';
import type { AssetCategory } from '@/types/asset';

import { type QrAssetPayload } from './qrFields';
import { parseQrAssetPayload } from './qrPayload';

/** Makers whose registration codes name the brand and the kind of gear, without inventing a photo or a spec. */
const SITE_HINTS: { host: RegExp; brand: string; category: AssetCategory }[] = [
  { host: /(^|\.)(ninjakitchen|sharkninja|registeryourninja|registryourninja)\./i, brand: 'Ninja', category: 'appliances' },
];

export function siteHint(url: string | undefined): { brand: string; category: AssetCategory } | undefined {
  if (!url) return undefined;
  try {
    const host = new URL(url).hostname;
    return SITE_HINTS.find((hint) => hint.host.test(host));
  } catch {
    return undefined;
  }
}

export function isRegistrationUrl(url: string | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return /register|registration|warranty/i.test(`${parsed.hostname}${parsed.pathname}`);
  } catch {
    return false;
  }
}

export function pageUrl(text: string, payload: QrAssetPayload): string | undefined {
  if (payload.sourceUrl) return payload.sourceUrl;
  try {
    const url = new URL(text);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}

/** The address `resolveScan` would fetch a page from for this scan, if it would fetch one. */
export function pageUrlForScan(text: string): string | undefined {
  return pageUrl(text, parseQrAssetPayload(text));
}

export function canAskCatalog(query: CatalogQuery): boolean {
  return Boolean(query.gtin || (query.brand && query.model));
}
