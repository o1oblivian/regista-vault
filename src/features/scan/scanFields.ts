/**
 * Shaping the values a scan found (names, specs, serials, steps) so they can fill the item form.
 */

import { isStoreBoilerplate, looksLikeLocator, productTitleParts, tidy } from '@/features/catalog/online/textClean';
import type { OnlineProduct } from '@/features/catalog/online/upcItemDb';
import { isValidGtin } from '@/lib/identifiers';

import { looksLikeStreetAddress } from './label/address';
import { type LabelReading } from './label/labelText';
import { type ResolvedScan } from './scanTypes';

function normCode(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '');
}

/**
 * The listed product that actually matches a scanned model or name.
 * The first search hit is ignored when it does not contain that code.
 */
export function matchListedProduct(needle: string, products: readonly OnlineProduct[]): OnlineProduct | null {
  const want = normCode(needle);
  if (want.length < 4) return null;
  let best: { product: OnlineProduct; score: number } | null = null;
  for (const product of products) {
    const model = normCode(product.model);
    const title = normCode(product.title);
    let score = 0;
    if (model.length >= 4 && (model === want || want.startsWith(model) || model.startsWith(want))) score = 5;
    else if (title.includes(want)) score = 4;
    else if (model.length >= 4 && want.includes(model)) score = 3;
    if (score > 0 && (!best || score > best.score)) best = { product, score };
  }
  return best?.product ?? null;
}

export function clean(value: string | undefined): string | undefined {
  const text = value ? tidy(value) : '';
  if (text === '' || looksLikeLocator(text)) return undefined;
  return text;
}

/** A catalog or page title with the shop name removed. A trailing size is returned on its own. */
export function presentName(value: string | undefined): { title?: string; size?: string } {
  const text = clean(value);
  if (!text || isStoreBoilerplate(text) || looksLikeStreetAddress(text)) return {};
  const parts = productTitleParts(text);
  const title = clean(parts.title);
  if (!title) return {};
  return { title, ...(parts.size ? { size: parts.size } : {}) };
}

export function addSpec(specs: ResolvedScan['specs'], key: string, value: string | undefined): void {
  const raw = value?.trim() ?? '';
  const detail = /^https?:\/\//i.test(raw) ? raw : tidy(raw);
  const name = tidy(key);
  if (name === '' || detail === '') return;
  if (specs.some((row) => row.key.toLowerCase() === name.toLowerCase())) return;
  specs.push({ key: name, value: detail });
}

export function formatSteps(steps: readonly string[] | undefined): string | undefined {
  if (!steps || steps.length === 0) return undefined;
  if (steps.length === 1) return steps[0];
  return steps.map((step, index) => `${index + 1}. ${step}`).join('\n');
}

/**
 * The barcode digits, or the same number with its spaces and check-digit grouping, or any other number that is a real
 * product number (right length, correct check digit). Not a serial. A number of the same length with a wrong check
 * digit is not a product number: it is a serial that happens to be long, and it is kept.
 */
function isBarcodeValue(value: string, barcode: string | undefined): boolean {
  const digits = value.replace(/\D/g, '');
  if (barcode && digits === barcode.replace(/\D/g, '')) return true;
  const compact = value.replace(/[\s-]/g, '');
  return /^\d{8}$|^\d{12,14}$/.test(compact) && isValidGtin(compact);
}

/**
 * What belongs in the serial number field. A labelled serial wins. A batch or purchase-order number fills it when
 * there is no serial. The barcode and the model number never do: those have their own fields.
 */
export function serialForForm(
  reading: LabelReading | undefined,
  payloadSerial: string | undefined,
  pageSerial: string | undefined,
  barcode: string | undefined
): string | undefined {
  const model = reading?.modelNumber?.toUpperCase();
  for (const value of [payloadSerial, reading?.serialNumber, pageSerial, reading?.batch]) {
    const text = clean(value);
    if (!text || isBarcodeValue(text, barcode)) continue;
    if (model && text.toUpperCase() === model) continue;
    return text;
  }
  return undefined;
}

/** A name with its brand in front, unless it already starts with it. */
export function withBrand(brand: string | undefined, name: string): string {
  if (!brand || name.toLowerCase().startsWith(brand.toLowerCase())) return name;
  return `${brand} ${name}`;
}
