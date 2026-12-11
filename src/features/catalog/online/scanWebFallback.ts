import type { AssetCategory } from '@/types/asset';

import { looksLikeStreetAddress } from './labelText';
import type { CodeLookupStatus } from './scanResolution';
import { productCodeFromScan, scanRouteKind, type ScanRouteKind } from './scannedCode';
import { looksLikeLocator } from './textClean';

/** What the in-app browser opens after a scan that still needs a product name. */
export interface WebCapture {
  /** A product page, or the barcode digits to search for one. */
  address: string;
  /** Used to choose the product photo on that page. */
  query: string;
}

export interface ScanWebInput {
  name?: string;
  brand?: string;
  modelNumber?: string;
  photo?: string;
  lookup?: { code: string; status: CodeLookupStatus };
  /**
   * True when this build read the printed label. False in Expo Go.
   * A label that already named the product skips the browser. A catalog miss with no label reader still opens it.
   */
  ocrAvailable?: boolean;
  /** Set when this phone has filed the product before. */
  categoryHint?: { remembered?: AssetCategory };
}

/** A page worth showing. A registration or warranty form is not a product page. */
export function productPageUrl(source: string): string | undefined {
  try {
    const url = new URL(source.trim());
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return undefined;
    if (/register|registration|warranty/i.test(`${url.hostname}${url.pathname}`)) return undefined;
    return url.toString();
  } catch {
    return undefined;
  }
}

/** A UPC, EAN, or the same number with its spaces. Anything else is empty. */
export function barcodeDigits(value: string): string {
  const direct = productCodeFromScan(value);
  if (direct) return direct;
  const digits = value.replace(/\D/g, '');
  if (/^\d{8}$/.test(digits) || /^\d{12,14}$/.test(digits)) return digits;
  return '';
}

function usableName(value: string | undefined): string {
  const text = value?.trim() ?? '';
  if (text === '' || looksLikeLocator(text) || looksLikeStreetAddress(text)) return '';
  return text;
}

function searchText(scan: ScanWebInput): string {
  const brand = usableName(scan.brand);
  const name = usableName(scan.name);
  const model = scan.modelNumber?.trim() ?? '';
  if (name) return brand && !name.toLowerCase().startsWith(brand.toLowerCase()) ? `${brand} ${name}` : name;
  const modeled = [brand, model].filter((part) => part !== '' && !looksLikeLocator(part)).join(' ');
  return modeled;
}

/** A product name or a model number. A street address and a bare barcode are not one. */
function hasProductDetails(scan: ScanWebInput): boolean {
  if (usableName(scan.name)) return true;
  const model = scan.modelNumber?.trim() ?? '';
  return model !== '' && !looksLikeLocator(model);
}

/**
 * What to search for, and what to match a photo against.
 * A name the scan already read comes first. The barcode digits are the fallback when the page named nothing.
 */
export function searchHint(scan: ScanWebInput, source: string): string {
  return searchText(scan) || barcodeDigits(source) || barcodeDigits(scan.lookup?.code ?? '');
}

function capture(address: string, query: string): WebCapture {
  return { address, query: query || address };
}

/**
 * A 1D barcode (UPC, EAN, Code 128) that the catalog finished: a name and a photo, and the code was found.
 * Anything less — not found, no name, or no photo — opens a web search for the barcode.
 * A scan that was only a printed label (no code) stays on the form.
 */
function linearCapture(scan: ScanWebInput, source: string): WebCapture | null {
  if (!source.trim()) return null;
  const photo = scan.photo?.trim() ?? '';
  const found = hasProductDetails(scan) && photo !== '' && scan.lookup?.status !== 'not-found';
  if (found) return null;

  const page = productPageUrl(source);
  const code = barcodeDigits(source) || barcodeDigits(scan.lookup?.code ?? '');
  const query = searchHint(scan, source);
  if (page) return capture(page, query);
  if (code) return capture(code, query);
  if (query && !looksLikeLocator(query)) return capture(query, query);
  return null;
}

/**
 * A QR code stays in the app. The only time it opens Find it online is when the payload has a real product
 * page and the item still has no photo — that page, not a search for the raw QR text.
 */
function qrCapture(scan: ScanWebInput, source: string): WebCapture | null {
  if (scan.photo?.trim()) return null;
  const page = productPageUrl(source);
  if (!page) return null;
  const query = searchHint(scan, source);
  return capture(page, query === page ? '' : query);
}

/**
 * The browser step after a scan, or null when Add item already has what it needs.
 * 1D codes go to Find it online when the catalog missed, or the name or the photo is missing.
 * QR codes never become a web search for the raw payload.
 */
export function webCaptureForScan(scan: ScanWebInput, source: string, kind: ScanRouteKind = scanRouteKind(undefined, source)): WebCapture | null {
  return kind === 'qr' ? qrCapture(scan, source) : linearCapture(scan, source);
}
