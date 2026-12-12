/**
 * Turns whatever a scanner read into a product barcode number, or null when it is not one. Barcodes arrive
 * as plain digits; QR codes on packaging may instead carry a GS1 Digital Link ("https://id.example/01/<gtin>")
 * or a web address with the number in a parameter. Anything else (a website, a Wi-Fi code) is not a product.
 */

const DIGITS = /^\d{8}$|^\d{12,14}$/;

/**
 * What a GS1 Digital Link carries beyond the product number: `/01/<gtin>/21/<serial>/10/<lot>`. The serial (AI 21)
 * and the lot (AI 10) belong in the item's Serial and Batch fields. Only a link that has a `/01/` product number is
 * read as one, so an ordinary web address with a `/10/` in its path is not mistaken for a lot.
 */
export function digitalLinkParts(url: URL): { gtin?: string; serial?: string; lot?: string } {
  const segments = url.pathname.split('/').filter(Boolean);
  const at = segments.indexOf('01');
  if (at === -1 || !DIGITS.test(segments[at + 1] ?? '')) return {};
  const parts: { gtin?: string; serial?: string; lot?: string } = { gtin: segments[at + 1] };
  const read = (index: number): string | undefined => {
    const raw = segments[index + 1];
    if (raw === undefined) return undefined;
    try {
      const value = decodeURIComponent(raw).trim();
      return value !== '' && value.length <= 40 ? value : undefined;
    } catch {
      return undefined;
    }
  };
  const serial = segments.indexOf('21', at + 2);
  const lot = segments.indexOf('10', at + 2);
  const serialValue = serial === -1 ? undefined : read(serial);
  const lotValue = lot === -1 ? undefined : read(lot);
  if (serialValue) parts.serial = serialValue;
  if (lotValue) parts.lot = lotValue;
  return parts;
}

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

/** True when a scanned value is a product number: a barcode, or a link that carries one. A bare web address is not. */
export function isProductNumber(scanned: string): boolean {
  return productCodeFromScan(scanned) !== null;
}

/**
 * The code to use when one photo holds several: a plain barcode number first, then a link that carries a product
 * number, then anything else in the order it was read. A pack with a marketing QR beside its barcode gives the barcode.
 */
export function bestCode(codes: readonly string[]): string | undefined {
  return (
    codes.find((code) => /^\d+$/.test(code) && isProductNumber(code)) ?? codes.find(isProductNumber) ?? codes[0]
  );
}

const MODEL_PARAMS = ['model', 'sku', 'mpn', 'item', 'pn', 'part', 'product'];
const SERIAL_PARAMS = ['serial', 'serialnumber', 'sn'];
const BRAND_PARAMS = ['brand', 'make', 'manufacturer'];
const NOT_A_PRODUCT = /^(WIFI|mailto:|tel:|geo:|MECARD|BEGIN:VCARD)/i;
/** A label code such as DB351SDANZ: letters and digits, not a sentence. */
const LABEL_CODE = /^(?=.*[A-Za-z])(?=.*\d)[A-Za-z0-9-]{4,24}$/;

/**
 * A path token that is not a product name: `Vmdmx`, `a8Kp2`, `xyz`.
 * A plate code (`DB351SDANZ`, `S70832-6`) and a readable slug (`omni-9`, `BlendBoss`) are not tokens.
 */
export function isOpaqueToken(value: string): boolean {
  const text = value.trim();
  if (text === '' || /\s/.test(text) || text.length > 16) return false;
  const vowels = (text.match(/[aeiou]/gi) ?? []).length;
  // A normal word (`Hilti`, `Ninja`, `BlendBoss`) or a plate code (`TS55`, `DB351SDANZ`, `S70832-6`).
  if (/^[A-Z][a-z]{2,}$/.test(text) && vowels > 0) return false;
  if (/^(?:[A-Z][a-z]{2,}){2,}$/.test(text)) return false;
  if (/^[a-z]+(?:-[a-z0-9]+)+$/i.test(text) && vowels >= 2) return false;
  if (/^[A-Z0-9-]{2,}$/.test(text) && /[A-Z]/.test(text) && /\d/.test(text)) return false;
  const mixed = /[a-z]/.test(text) && /[A-Z]/.test(text);
  if (mixed) return true;
  return vowels === 0 && /[A-Za-z]/.test(text) && text.length <= 8 && !/\d/.test(text);
}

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
    let segment = segments[i] ?? '';
    try {
      segment = decodeURIComponent(segment);
    } catch {
      // A broken escape is not a model code.
    }
    if (isOpaqueToken(segment) || /^(qr|q|r|go|s|link|l)$/i.test(segment)) continue;
    if (LABEL_CODE.test(segment)) return segment;
  }
  return undefined;
}

/** How a scan should be routed. A 1D code is looked up, then searched. A QR payload stays in the app. */
export type ScanRouteKind = 'linear' | 'qr';

/** True when the text is only a product number, not a link that happens to contain one. */
function isBareProductNumber(text: string): boolean {
  if (/^https?:\/\//i.test(text)) return false;
  const code = productCodeFromScan(text);
  if (!code) return false;
  const compact = text.replace(/\s/g, '');
  return compact === code || text.replace(/\D/g, '') === code;
}

/**
 * 1D symbols (UPC, EAN, Code 128) stay on the catalog path. QR, Data Matrix, Aztec and PDF417 stay on the
 * QR path, unless the mark itself is nothing but a product number.
 * With no symbol from the camera, a web address is a QR payload and a bare number is a 1D code.
 */
export function scanRouteKind(type: string | undefined, payload: string): ScanRouteKind {
  const kind = (type ?? '').toLowerCase();
  const text = payload.trim();
  const matrix = kind.includes('qr') || kind.includes('datamatrix') || kind.includes('pdf417') || kind.includes('aztec');
  if (matrix) return isBareProductNumber(text) ? 'linear' : 'qr';
  if (kind) return 'linear';
  if (/^https?:\/\//i.test(text)) return 'qr';
  if (text === '' || isBareProductNumber(text)) return 'linear';
  return 'qr';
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
