/**
 * Turns whatever a scanner read into a product barcode number, or null when it is not one. Barcodes arrive
 * as plain digits; QR codes on packaging may instead carry a GS1 Digital Link ("https://id.example/01/<gtin>")
 * or a web address with the number in a parameter. Anything else (a website, a Wi-Fi code) is not a product.
 */

const DIGITS = /^\d{8}$|^\d{12,14}$/;

function fromUrl(text: string): string | null {
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return null;
  }

  // GS1 Digital Link: the GTIN follows the "01" application identifier in the path.
  const segments = url.pathname.split('/').filter(Boolean);
  const at = segments.indexOf('01');
  if (at !== -1 && DIGITS.test(segments[at + 1] ?? '')) return segments[at + 1];

  for (const name of ['gtin', 'ean', 'upc', 'barcode']) {
    const value = url.searchParams.get(name);
    if (value && DIGITS.test(value)) return value;
  }
  return null;
}

/** The product number in a scanned value, without leading zero padding beyond what the barcode carries. */
export function productCodeFromScan(scanned: string): string | null {
  const text = scanned.trim();
  if (DIGITS.test(text)) return text;
  return fromUrl(text);
}

const MODEL_PARAMS = ['model', 'sku', 'mpn', 'item', 'pn', 'part', 'product'];
const SERIAL_PARAMS = ['serial', 'serialnumber', 'sn'];
const BRAND_PARAMS = ['brand', 'make', 'manufacturer'];
const NOT_A_PRODUCT = /^(WIFI|mailto:|tel:|geo:|MECARD|BEGIN:VCARD)/i;
/** A label code such as DB351SDANZ: letters and digits, not a sentence. */
const LABEL_CODE = /^(?=.*[A-Za-z])(?=.*\d)[A-Za-z0-9-]{4,24}$/;

/** A plate or carton code, as opposed to a product name or a web address. */
export function isLabelCode(value: string): boolean {
  return LABEL_CODE.test(value.trim());
}

export type ScanReading =
  | { kind: 'barcode'; code: string }
  | { kind: 'item'; brand?: string; model?: string; serial?: string; search: string }
  | { kind: 'link' }
  | { kind: 'empty' };

function param(url: URL, names: readonly string[]): string | undefined {
  const wanted = new Set(names);
  for (const [key, value] of url.searchParams) {
    const trimmed = value.trim();
    if (trimmed && wanted.has(key.toLowerCase())) return trimmed;
  }
  return undefined;
}

function modelInPath(url: URL): string | undefined {
  const segments = url.pathname.split('/').filter(Boolean);
  for (let i = segments.length - 1; i >= 0; i--) {
    const segment = decodeURIComponent(segments[i] ?? '');
    if (LABEL_CODE.test(segment)) return segment;
  }
  return undefined;
}

/**
 * A barcode scan is a product number. A QR code often is not: it can be a registration link carrying the
 * model and serial, or the model printed on the plate. Anything else (a bare website, a Wi-Fi code) is a link.
 */
export function readScan(scanned: string): ScanReading {
  const text = scanned.trim();
  if (!text) return { kind: 'empty' };
  const code = productCodeFromScan(text);
  if (code) return { kind: 'barcode', code };
  if (NOT_A_PRODUCT.test(text)) return { kind: 'link' };

  let url: URL | null = null;
  try {
    url = new URL(text);
  } catch {
    url = null;
  }

  if (url && (url.protocol === 'http:' || url.protocol === 'https:')) {
    const model = param(url, MODEL_PARAMS) ?? modelInPath(url);
    const serial = param(url, SERIAL_PARAMS);
    const brand = param(url, BRAND_PARAMS);
    const search = [brand, model].filter(Boolean).join(' ');
    if (search || serial) return { kind: 'item', brand, model, serial, search };
    return { kind: 'link' };
  }

  if (text.length <= 40 && LABEL_CODE.test(text)) return { kind: 'item', model: text, search: text };
  return { kind: 'link' };
}

/** The serial to write into the serial field, or null when the code is a link with no serial in it. */
export function serialFromScan(scanned: string): string | null {
  const reading = readScan(scanned);
  if (reading.kind === 'item' && reading.serial) return reading.serial;
  if (reading.kind === 'barcode') return reading.code;
  if (reading.kind === 'item' && reading.model && !scanned.includes('://')) return reading.model;
  return null;
}
