import { gtinKey } from '@/lib/identifiers';
import type { Asset } from '@/types/asset';

/** Lowercase letters and digits only, so "SN-12 34" and "sn1234" compare equal. */
function squash(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]/g, '');
}

/** The spec a scan stores a product's barcode under. */
const BARCODE_SPEC = 'barcode';

/** True when the item was filed from a scan of this product number, however the pack prints it (UPC-A or EAN-13). */
function hasBarcode(asset: Asset, key: string): boolean {
  if (key === '') return false;
  return Object.entries(asset.specs ?? {}).some(([name, value]) => name.trim().toLowerCase() === BARCODE_SPEC && gtinKey(value) === key);
}

export type FindReason = 'serial' | 'serial-in-code' | 'barcode' | 'model' | 'partial' | 'text';

export interface FindResult {
  asset: Asset;
  score: number;
  reason: FindReason;
}

/** A serial must be at least this long to be recognised inside a longer scanned code, so "1" cannot match a URL. */
const MIN_SERIAL_IN_CODE = 5;
/** Scores at or above this are treated as "this is the item" when a scan returns exactly one. */
export const CONFIDENT_SCORE = 80;

/**
 * Finds items from a scanned barcode or QR payload or from typed text, best match first. Works entirely on this
 * device against what is stored.
 *
 * - The same serial (ignoring case, spaces and dashes) is the strongest match.
 * - A scanned payload that contains an item's serial (a QR label that encodes a URL or "SN:..." text) matches too.
 * - The same model number comes next, then partial serial or model matches, then name, brand and location text.
 */
export function findAssets(assets: readonly Asset[], query: string): FindResult[] {
  const code = squash(query);
  if (code === '') return [];
  const text = query.trim().toLowerCase();
  // A bare product number (a UPC or EAN) is also compared with the barcode each item was filed under.
  const barcode = /^\d{7,14}$/.test(text.replace(/\s/g, '')) ? gtinKey(text) : '';
  const results: FindResult[] = [];

  for (const asset of assets) {
    const serial = squash(asset.serialNumber ?? '');
    const model = squash(asset.modelNumber);
    let match: { score: number; reason: FindReason } | null = null;

    if (serial !== '' && serial === code) match = { score: 100, reason: 'serial' };
    else if (serial.length >= MIN_SERIAL_IN_CODE && code.length > serial.length && code.includes(serial)) match = { score: 90, reason: 'serial-in-code' };
    else if (hasBarcode(asset, barcode)) match = { score: 85, reason: 'barcode' };
    else if (model !== '' && model === code) match = { score: 80, reason: 'model' };
    else if (code.length >= 3 && serial.includes(code)) match = { score: 60, reason: 'partial' };
    else if (code.length >= 3 && model.includes(code)) match = { score: 50, reason: 'partial' };
    else if (
      text.length >= 2 &&
      [asset.name, asset.brand, asset.location, asset.store ?? ''].some((field) => field.toLowerCase().includes(text))
    ) {
      match = { score: 30, reason: 'text' };
    }

    if (match) results.push({ asset, ...match });
  }

  return results.sort((a, b) => b.score - a.score || a.asset.name.localeCompare(b.asset.name));
}

/** The one item a scan clearly identifies, or null when it found none or several. */
export function singleConfidentMatch(results: readonly FindResult[]): Asset | null {
  const confident = results.filter((result) => result.score >= CONFIDENT_SCORE);
  return confident.length === 1 && confident[0] ? confident[0].asset : null;
}

export const REASON_LABELS: Record<FindReason, string> = {
  serial: 'Serial match',
  'serial-in-code': 'Serial found in code',
  barcode: 'Barcode match',
  model: 'Model match',
  partial: 'Partial match',
  text: 'Name or place',
};
