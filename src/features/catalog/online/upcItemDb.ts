/**
 * Online product lookup against UPCitemdb's free "trial" API: no key, about 100 searches a day per
 * device, US-centric and noisy (accessories turn up next to the product). It is a convenience for finding
 * a name, brand and photo, never a source of truth: prices are deliberately not read, because they are
 * in an unknown currency.
 */

import { cleanText } from '@/lib/htmlText';
import type { AssetCategory } from '@/types/asset';

import { bestHttpsImage } from './productImage';
import { cleanProductTitle, clipAtWord } from './textClean';

const SEARCH_ENDPOINT = 'https://api.upcitemdb.com/prod/trial/search';
const LOOKUP_ENDPOINT = 'https://api.upcitemdb.com/prod/trial/lookup';
const REQUEST_TIMEOUT_MS = 8_000;
/** A barcode scan should not sit on "Fetching product details" while a trial API hangs. */
const LOOKUP_TIMEOUT_MS = 2_500;
const MAX_RESULTS = 12;

export interface OnlineProduct {
  /** EAN or UPC barcode number, stable per product. */
  id: string;
  title: string;
  brand: string;
  model: string;
  /** UPCitemdb's category trail, such as "Electronics > Audio > Speakers". May be empty. */
  categoryPath: string;
  /** Always `https`; absent when the listing has no secure image. */
  imageUrl?: string;
  /** A short description from the catalog, when it sent one. */
  description?: string;
  /** Regista category id inferred from the name, when one was found. */
  category?: string;
  /** Usual warranty for that category, in months. */
  warrantyMonths?: number;
  /** Set only on a listing built from this phone's own records: the category the owner filed the product under. */
  ownCategory?: AssetCategory;
}

export type OnlineSearchFailure = 'offline' | 'rate_limited' | 'timeout' | 'unavailable';

export class OnlineSearchError extends Error {
  constructor(
    readonly reason: OnlineSearchFailure,
    message: string
  ) {
    super(message);
    this.name = 'OnlineSearchError';
  }
}

/** What to tell the owner for each way a search can fail. Never a stack trace or an HTTP code. */
export function describeOnlineFailure(reason: OnlineSearchFailure): string {
  switch (reason) {
    case 'offline':
      return 'You appear to be offline. You can still add it by name below.';
    case 'rate_limited':
      return 'Live results are busy on this internet connection. Switch between Wi-Fi and mobile data and try again, or add it by name below.';
    case 'timeout':
      return 'The product lookup took too long to answer. Try again, or add the item yourself below.';
    case 'unavailable':
      return 'The product lookup is not available right now. Try again, or add the item yourself below.';
  }
}

function text(value: unknown): string {
  return typeof value === 'string' ? cleanText(value) : '';
}

function secureImage(images: unknown): string | undefined {
  return bestHttpsImage(images);
}

function clip(value: string): string {
  return clipAtWord(value, 240, '...');
}

/** Reads the API body defensively. Anything without a title or barcode is dropped, and repeats are merged. */
export function parseUpcItems(body: unknown): OnlineProduct[] {
  const items = (body as { items?: unknown } | null)?.items;
  if (!Array.isArray(items)) return [];

  const seen = new Set<string>();
  const products: OnlineProduct[] = [];
  for (const raw of items as Record<string, unknown>[]) {
    const title = cleanProductTitle(text(raw?.title));
    const id = text(raw?.ean) || text(raw?.upc);
    if (title === '' || id === '' || seen.has(id)) continue;
    seen.add(id);

    const imageUrl = secureImage(raw.images);
    const description = clip(text(raw.description));
    products.push({
      id,
      title,
      brand: text(raw.brand),
      model: text(raw.model),
      categoryPath: text(raw.category),
      ...(imageUrl ? { imageUrl } : {}),
      ...(description ? { description } : {}),
    });
    if (products.length >= MAX_RESULTS) break;
  }
  return products;
}

export function buildSearchUrl(query: string): string {
  return `${SEARCH_ENDPOINT}?s=${encodeURIComponent(query.trim())}&match_mode=0&type=product&offset=0`;
}

export function buildLookupUrl(barcode: string): string {
  return `${LOOKUP_ENDPOINT}?upc=${encodeURIComponent(barcode.trim())}`;
}

type FetchLike = (url: string, init?: { signal?: AbortSignal; headers?: Record<string, string> }) => Promise<{
  ok: boolean;
  status: number;
  json: () => Promise<unknown>;
}>;

/**
 * Searches UPCitemdb for `query`. Resolves with the (possibly empty) list of products, or rejects with an
 * `OnlineSearchError` whose `reason` says what went wrong.
 */
export function searchProductsOnline(
  query: string,
  fetchImpl: FetchLike = fetch as unknown as FetchLike,
  timeoutMs: number = REQUEST_TIMEOUT_MS
): Promise<OnlineProduct[]> {
  return fetchProducts(buildSearchUrl(query), fetchImpl, timeoutMs);
}

/** Looks a scanned EAN or UPC up. Resolves with the product, or null when the database does not know the code. */
export async function lookupBarcode(
  barcode: string,
  fetchImpl: FetchLike = fetch as unknown as FetchLike,
  timeoutMs: number = LOOKUP_TIMEOUT_MS
): Promise<OnlineProduct | null> {
  const products = await fetchProducts(buildLookupUrl(barcode), fetchImpl, timeoutMs);
  return products[0] ?? null;
}

async function fetchProducts(url: string, fetchImpl: FetchLike, timeoutMs: number): Promise<OnlineProduct[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    let response;
    try {
      response = await fetchImpl(url, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      });
    } catch (error) {
      if (controller.signal.aborted || (error as { name?: string } | null)?.name === 'AbortError') {
        throw new OnlineSearchError('timeout', 'The product lookup timed out.');
      }
      throw new OnlineSearchError('offline', 'The product lookup could not be reached.');
    }

    if (response.status === 429) throw new OnlineSearchError('rate_limited', 'Daily lookup limit reached.');
    if (response.status === 404) return [];
    if (!response.ok) throw new OnlineSearchError('unavailable', `Lookup answered ${response.status}.`);

    let body: unknown;
    try {
      body = await response.json();
    } catch {
      throw new OnlineSearchError('unavailable', 'The lookup answered with something unreadable.');
    }

    const code = text((body as { code?: unknown } | null)?.code);
    if (code === 'EXCEED_LIMIT') throw new OnlineSearchError('rate_limited', 'Daily lookup limit reached.');
    if (code !== '' && code !== 'OK') throw new OnlineSearchError('unavailable', `Lookup answered ${code}.`);

    return parseUpcItems(body);
  } finally {
    clearTimeout(timer);
  }
}

/** Copies any field the first product is missing from the second. Either side may be a miss. */
export function fillProduct(primary: OnlineProduct | null, extra: OnlineProduct | null): OnlineProduct | null {
  if (!primary) return extra;
  if (!extra) return primary;
  const imageUrl = bestHttpsImage([primary.imageUrl, extra.imageUrl]);
  const description = primary.description || extra.description;
  return {
    id: primary.id || extra.id,
    title: primary.title || extra.title,
    brand: primary.brand || extra.brand,
    model: primary.model || extra.model,
    categoryPath: primary.categoryPath || extra.categoryPath,
    ...(imageUrl ? { imageUrl } : {}),
    ...(description ? { description } : {}),
  };
}
