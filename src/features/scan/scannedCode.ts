/**
 * Turns whatever a scanner read into a product barcode number, or null when it is not one. Barcodes arrive
 * as plain digits; QR codes on packaging may instead carry a GS1 Digital Link ("https://id.example/01/<gtin>")
 * or a web address with the number in a parameter. Anything else (a website, a Wi-Fi code) is not a product.
 */

import { isValidGtin, normalizeGtin } from '@/lib/identifiers';

import { normalizeDateValue } from './qrValues';

const DIGITS = /^\d{8}$|^\d{12,14}$/;

/**
 * What a GS1 Digital Link carries beyond the product number: `/01/<gtin>/21/<serial>/10/<lot>`,
 * plus production/packaging dates (AI 11/13), expiry/best-before (AI 15/17) and part/variant ids (AI 240/241).
 * Only a link that has a `/01/` product number (or a `?01=` parameter with a product number) is read as one.
 */
export interface DigitalLinkParts {
  gtin?: string;
  serial?: string;
  lot?: string;
  part?: string;
  manufactureDate?: string;
  expiryDate?: string;
}

export interface Gs1Parts extends DigitalLinkParts {
  gtin: string;
}

const GS1_OPTIONAL_AIS = ['10', '11', '13', '15', '17', '21', '240', '241'] as const;
const GS1_LINK_VALUE_MAX = 40;
const GS1_PART_VALUE_MAX = 30;

function readLinkValue(raw: string | undefined, max: number): string | undefined {
  if (raw === undefined) return undefined;
  try {
    const value = decodeURIComponent(raw).trim();
    return value !== '' && value.length <= max ? value : undefined;
  } catch {
    return undefined;
  }
}

/** `10`→lot, `21`→serial, `240`/`241`→part, `11`/`13`→manufacture date, `15`/`17`→expiry date. */
function gs1Fields(values: Map<string, string>, gtin: string): Gs1Parts {
  const serial = values.get('21');
  const lot = values.get('10');
  const part = values.get('240') ?? values.get('241');
  const made = values.get('11') ?? values.get('13');
  const expires = values.get('17') ?? values.get('15');
  const manufactureDate = made ? normalizeDateValue(made) : undefined;
  const expiryDate = expires ? normalizeDateValue(expires) : undefined;
  return {
    gtin,
    ...(serial ? { serial } : {}),
    ...(lot ? { lot } : {}),
    ...(part ? { part } : {}),
    ...(manufactureDate ? { manufactureDate } : {}),
    ...(expiryDate ? { expiryDate } : {}),
  };
}

export function digitalLinkParts(url: URL): DigitalLinkParts {
  const segments = url.pathname.split('/').filter(Boolean);
  const at = segments.indexOf('01');
  const pathGtin = at === -1 ? '' : (segments[at + 1] ?? '');
  const queryGtin = url.searchParams.get('01') ?? '';
  const gtin = normalizeGtin(pathGtin) ?? normalizeGtin(queryGtin);
  if (!gtin) return {};
  const values = new Map<string, string>();
  for (const ai of GS1_OPTIONAL_AIS) {
    const index = at === -1 ? -1 : segments.indexOf(ai, at + 2);
    if (at !== -1 && index === -1) continue;
    const raw = at !== -1 ? segments[index + 1] : (url.searchParams.get(ai) ?? undefined);
    const value = readLinkValue(raw, ai.length === 3 ? GS1_PART_VALUE_MAX : GS1_LINK_VALUE_MAX);
    if (value) values.set(ai, value);
  }
  return gs1Fields(values, gtin);
}

function fromUrl(text: string): string | null {
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return null;
  }

  // GS1 Digital Link: the GTIN follows the "01" application identifier in the path or query.
  const segments = url.pathname.split('/').filter(Boolean);
  const at = segments.indexOf('01');
  if (at !== -1) {
    const gtin = normalizeGtin(segments[at + 1] ?? '');
    if (gtin) return gtin;
  }
  const queryGtin = normalizeGtin(url.searchParams.get('01') ?? '');
  if (queryGtin) return queryGtin;

  for (const name of ['gtin', 'ean', 'upc', 'barcode']) {
    const value = normalizeGtin(url.searchParams.get(name) ?? '');
    if (value) return value;
  }
  return null;
}

/** Application identifiers with a fixed length, in digits, that can sit between the ones this reads. */
const GS1_FIXED: Record<string, number> = { '00': 18, '02': 14, '11': 6, '12': 6, '13': 6, '15': 6, '16': 6, '17': 6, '20': 2 };
const GS1_VARIABLE = new Set(['10', '21', '240', '241']);
const GROUP_SEPARATOR = '\u001d';
const MAX_GS1_VALUE = 30;

/** `(01)09506000134352(21)SN12345(10)LOT7`, or the same without brackets as a Data Matrix delivers it. */
function gs1Pairs(text: string): Map<string, string> | null {
  const pairs = new Map<string, string>();
  if (/^\(\d{2,4}\)/.test(text)) {
    for (const match of text.matchAll(/\((\d{2,4})\)([^(]*)/g)) {
      const value = (match[2] ?? '').replace(new RegExp(GROUP_SEPARATOR, 'g'), '').trim();
      if (value !== '' && !pairs.has(match[1] as string)) pairs.set(match[1] as string, value);
    }
    return pairs;
  }
  if (!/^01\d{14}/.test(text)) return null;
  const prefix = text.slice(2, 16);
  const prefixGtin = normalizeGtin(prefix);
  if (!prefixGtin) return null;
  pairs.set('01', prefixGtin);
  let rest = text.slice(16);
  while (rest !== '') {
    if (rest.startsWith(GROUP_SEPARATOR)) {
      rest = rest.slice(1);
      continue;
    }
    const ai = rest.startsWith('240') ? '240' : rest.startsWith('241') ? '241' : rest.slice(0, 2);
    const fixed = GS1_FIXED[ai];
    if (fixed !== undefined) {
      const value = rest.slice(ai.length, ai.length + fixed);
      if (value.length < fixed) break;
      if (!pairs.has(ai)) pairs.set(ai, value);
      rest = rest.slice(ai.length + fixed);
      continue;
    }
    if (!GS1_VARIABLE.has(ai)) break;
    const end = rest.indexOf(GROUP_SEPARATOR);
    const value = rest.slice(ai.length, end === -1 ? undefined : end).slice(0, MAX_GS1_VALUE);
    if (value === '') break;
    if (!pairs.has(ai)) pairs.set(ai, value);
    rest = end === -1 ? '' : rest.slice(end + 1);
  }
  return pairs;
}

/**
 * The product, serial, lot, part/variant and dates in a GS1 element string, as printed under a Data Matrix or
 * Aztec mark on electronics and medicines. Only text whose product number has a correct check digit counts, so a
 * long serial that happens to start with `01` is not read as one. Anything else is null.
 */
export function gs1Parts(scanned: string): Gs1Parts | null {
  const text = scanned
    .trim()
    // An AIM symbology identifier some readers put in front (`]d2`).
    .replace(/^\](?:d2|C1|e0|Q3|z\d)/i, '');
  const pairs = gs1Pairs(text);
  const rawGtin = pairs?.get('01');
  const gtin = rawGtin && /^\d{14}$/.test(rawGtin) && isValidGtin(rawGtin) ? rawGtin : undefined;
  if (!pairs || !gtin) return null;
  return gs1Fields(pairs, gtin);
}

/** The product number in a scanned value, without leading zero padding beyond what the barcode carries. */
export function productCodeFromScan(scanned: string): string | null {
  const text = scanned.trim();
  const compact = text.replace(/[\s-]+/g, '');
  const normalized = normalizeGtin(compact) ?? (DIGITS.test(compact) ? compact : null);
  if (normalized) return normalized;
  return fromUrl(text) ?? gs1Parts(text)?.gtin ?? null;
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

/**
 * How a scan should be routed. A 1D product code is looked up, then searched. A QR payload stays in the app. An
 * `identifier` is a 1D code that is not a product number (a Code 128 or Code 39 serial label): it names this unit, so
 * it goes to the Serial field and is never looked up as a product.
 */
export type ScanRouteKind = 'linear' | 'qr' | 'identifier';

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

/** Symbologies whose reader checks the check digit itself: what they return is a real product number. */
const CHECKED_PRODUCT_SYMBOLS = /ean[-_ ]?(?:13|8)|upc[-_ ]?[ae]/i;
const ITF_SYMBOL = /itf|interleaved/i;
/** The shortest 1D value taken for a serial. Shorter reads are almost always noise from a patterned background. */
const MIN_IDENTIFIER_LENGTH = 4;
const IDENTIFIER_TEXT = /^[A-Za-z0-9][A-Za-z0-9\-./ ]*$/;

/**
 * What a 1D symbol read from the camera is. `product`: a UPC or EAN, a GTIN in another symbology with a correct
 * check digit, or a link or element string that carries one. `identifier`: any other short, plain value, which is a
 * serial or a model printed as bars. `misread`: too short to mean anything, or an ITF-14 whose check digit is wrong,
 * which is how that symbology fails on stripes and fabric. With no symbology known, a number the right length for a
 * product stays one, as it always has.
 */
export function linearRole(type: string | undefined, payload: string): 'product' | 'identifier' | 'misread' {
  const kind = (type ?? '').toLowerCase();
  const text = payload.trim();
  if (text === '') return 'misread';
  if (productCodeFromScan(text) !== null && !/^\d+$/.test(text)) return 'product';
  if (/^\d+$/.test(text)) {
    if (DIGITS.test(text)) {
      if (kind === '' || CHECKED_PRODUCT_SYMBOLS.test(kind) || isValidGtin(text)) return 'product';
      return ITF_SYMBOL.test(kind) ? 'misread' : 'identifier';
    }
    return text.length >= MIN_IDENTIFIER_LENGTH ? 'identifier' : 'misread';
  }
  // A value with other punctuation (a link, JSON, a sentence) is not a plain printed number. Routed as it always was.
  if (!IDENTIFIER_TEXT.test(text)) return 'product';
  return text.length >= MIN_IDENTIFIER_LENGTH ? 'identifier' : 'misread';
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
