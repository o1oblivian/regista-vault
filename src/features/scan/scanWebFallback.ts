import { looksLikeLocator } from '@/features/catalog/online/textClean';
import type { AssetCategory } from '@/types/asset';

import { looksLikeStreetAddress } from './label/address';
import type { CodeLookupStatus } from './scanTypes';
import { isOpaqueToken, productCodeFromScan, scanRouteKind, type ScanRouteKind } from './scannedCode';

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
  if (text === '' || looksLikeLocator(text) || looksLikeStreetAddress(text) || isOpaqueToken(text)) return '';
  return text;
}

function usableModel(value: string | undefined): string {
  const text = value?.trim() ?? '';
  if (text === '' || looksLikeLocator(text) || isOpaqueToken(text)) return '';
  return text;
}

/** The product words already in hand: name, then brand and model. A street address and a redirect slug are not words. */
export function productHint(scan: ScanWebInput): string {
  const brand = usableName(scan.brand);
  const model = usableModel(scan.modelNumber);
  const name = usableName(scan.name);
  if (name) return brand && !name.toLowerCase().startsWith(brand.toLowerCase()) ? `${brand} ${name}` : name;
  return [brand, model].filter(Boolean).join(' ');
}

/**
 * The web search for a 1D code the catalog did not finish.
 * `"<barcode>" OR <barcode> product`, plus the product name and any model the label already named.
 */
export function barcodeSearchQuery(code: string, hint: string, model = ''): string {
  const digits = barcodeDigits(code);
  const extra = hint.trim();
  const plate = model.trim();
  const words = extra && plate && !extra.toLowerCase().includes(plate.toLowerCase()) ? `${extra} ${plate}` : extra || plate;
  if (!digits) return words;
  const head = `"${digits}" OR ${digits} product`;
  if (words === '' || words === digits || words.replace(/\s/g, '') === digits) return head;
  return `${head} ${words}`;
}

/** Words worth writing into the item name. A page address, or the barcode search wrapped around one, is not a name. */
export function itemNameFromQuery(value: string | undefined): string {
  const text = value?.trim() ?? '';
  if (text === '' || /^https?:\/\//i.test(text)) return '';
  const stripped = text.replace(/^"\d{8,14}"\s+OR\s+\d{8,14}\s+product\b\s*/i, '').trim();
  if (stripped === '' || /^"\d{8,14}"/.test(stripped)) return '';
  return stripped;
}

/** A product name or a model number. A street address, a redirect slug and a bare barcode are not one. */
function hasProductDetails(scan: ScanWebInput): boolean {
  if (usableName(scan.name)) return true;
  return usableModel(scan.modelNumber) !== '';
}

function hasPhoto(scan: ScanWebInput): boolean {
  return (scan.photo?.trim() ?? '') !== '';
}

/**
 * What to search for, and what to match a photo against.
 * A name the scan already read comes first. The barcode digits are the fallback when the page named nothing.
 */
export function searchHint(scan: ScanWebInput, source: string): string {
  return productHint(scan) || barcodeDigits(source) || barcodeDigits(scan.lookup?.code ?? '');
}

function capture(address: string, query: string): WebCapture {
  return { address, query };
}

/** The address exactly as scanned, when it is an http(s) URL. Registration links are kept; they are still that URL. */
export function exactHttpUrl(source: string): string | undefined {
  const text = source.trim();
  try {
    const url = new URL(text);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return undefined;
    return text;
  } catch {
    return undefined;
  }
}

/** A store's front door (`https://saucony.com/` or `https://saucony.com/en`), not a product path. */
export function isGenericHome(source: string): boolean {
  try {
    const url = new URL(source.trim());
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;
    const path = url.pathname.replace(/\/+$/, '');
    return path === '' || /^\/[a-z]{2}(?:[-_][a-z]{2})?$/i.test(path);
  } catch {
    return false;
  }
}

/**
 * The QR to open beside a 1D code. A product path is used whenever the barcode did not already finish the item.
 * A homepage or a registration link is used only when the catalog missed or the label named nothing.
 */
function companionAddress(companion: string | undefined, scan: ScanWebInput): string | undefined {
  const exact = exactHttpUrl(companion ?? '');
  if (!exact) return undefined;
  const missed = scan.lookup?.status === 'not-found' || !hasProductDetails(scan);
  const product = Boolean(productPageUrl(exact)) && !isGenericHome(exact);
  if (product || missed) return exact;
  return undefined;
}

/**
 * Step 1 only when the scan already has a real product name or model and a photo, and a 1D lookup did not miss.
 * Anything less opens Find it online. A printed label with no code searches the product words, not a blank form.
 */
function linearCapture(scan: ScanWebInput, source: string, companionUrl?: string): WebCapture | null {
  const hint = productHint(scan);
  if (hasProductDetails(scan) && hasPhoto(scan) && scan.lookup?.status !== 'not-found') return null;

  const companion = companionAddress(companionUrl, scan);
  if (companion) return capture(companion, hint);

  const page = exactHttpUrl(source);
  if (page) return capture(page, hint);
  const code = barcodeDigits(source) || barcodeDigits(scan.lookup?.code ?? '');
  if (code) return capture(barcodeSearchQuery(code, hint, usableModel(scan.modelNumber)), hint);
  if (hint) return capture(hint, hint);
  return null;
}

/**
 * An http(s) QR opens that exact URL. The path is not turned into a name.
 * Structured text (`Model:`, `S/N:`, `Ninja DB351SDANZ`) stays on the form once a photo is already in hand.
 * Without a photo it searches the extracted product name, never the raw payload.
 */
function qrCapture(scan: ScanWebInput, source: string): WebCapture | null {
  const page = exactHttpUrl(source);
  if (page) return capture(page, productHint(scan));
  if (hasProductDetails(scan) && hasPhoto(scan)) return null;
  const hint = productHint(scan);
  if (!hint) return null;
  return capture(hint, hint);
}

/**
 * The browser step after a scan, or null when Add item already has a name and a photo.
 * 1D codes search `"<barcode>" OR <barcode> product` plus the label text, unless a product-page QR was on the same pack.
 * QR URLs open that exact address. Structured QR text is never sent to a web search as the raw payload.
 */
export function webCaptureForScan(
  scan: ScanWebInput,
  source: string,
  kind: ScanRouteKind = scanRouteKind(undefined, source),
  companionUrl?: string
): WebCapture | null {
  return kind === 'qr' ? qrCapture(scan, source) : linearCapture(scan, source, companionUrl);
}
