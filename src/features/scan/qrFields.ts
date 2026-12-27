/**
 * The item fields a QR code can carry, and how each label, link parameter or JSON key fills them.
 */

import { findBrand, findModel, findSerial } from '@/features/capture/extract/parseDocumentText';
import { looksLikeLocator, tidy } from '@/features/catalog/online/textClean';
import { normalizeGtin } from '@/lib/identifiers';

import {
  httpUrl,
  labelKey,
  moneyAmount,
  normalizeDateValue,
  promoteUrl,
  purchaseDateFromText,
  textOf,
  warrantyMonthsFromText,
} from './qrValues';
import { isOpaqueToken } from './scannedCode';

/** Fields a QR code can carry about an item. Anything missing was not in the code. */
export interface QrAssetPayload {
  name?: string;
  brand?: string;
  model?: string;
  serialNumber?: string;
  /** A UPC/EAN/GTIN-14 product number carried by a GS1 payload, URL or JSON QR code. */
  gtin?: string;
  /** Lot, batch or purchase-order number, kept apart from the unit serial. */
  batchLot?: string;
  /** Production/packaging date (GS1 AI 11/13) or a JSON manufacture date, as `YYYY-MM-DD`. */
  manufactureDate?: string;
  /** Expiry or best-before date (GS1 AI 15/17), as `YYYY-MM-DD`. */
  expiryDate?: string;
  /** `YYYY-MM-DD` when the code gave a real calendar date. */
  purchaseDate?: string;
  warrantyMonths?: number;
  notes?: string;
  /** What a label or code printed as the price. A lookup estimate is not written here. */
  price?: string;
  sourceUrl?: string;
  /** A product manual linked by the code; separate from the page the code pointed at. */
  manualUrl?: string;
  /** Labelled pairs the code actually carried, such as `Weight: 4 kg`. */
  specs?: { key: string; value: string }[];
  /** Steps the code listed under Setup, Steps or Instructions. */
  setupSteps?: string[];
}

export const FIELD_LABELS: Record<string, keyof QrAssetPayload> = {
  name: 'name',
  title: 'name',
  product: 'name',
  item: 'name',
  n: 'name',
  brand: 'brand',
  make: 'brand',
  manufacturer: 'brand',
  b: 'brand',
  model: 'model',
  modelnumber: 'model',
  sku: 'model',
  mpn: 'model',
  pn: 'model',
  mdl: 'model',
  m: 'model',
  part: 'model',
  partnumber: 'model',
  partno: 'model',
  variant: 'model',
  variantpart: 'model',
  serial: 'serialNumber',
  serialnumber: 'serialNumber',
  sn: 'serialNumber',
  s: 'serialNumber',
  gtin: 'gtin',
  ean: 'gtin',
  upc: 'gtin',
  barcode: 'gtin',
  batch: 'batchLot',
  batchlot: 'batchLot',
  batchpo: 'batchLot',
  lot: 'batchLot',
  lotnumber: 'batchLot',
  lotno: 'batchLot',
  po: 'batchLot',
  manufacturedate: 'manufactureDate',
  mfgdate: 'manufactureDate',
  mfg: 'manufactureDate',
  productiondate: 'manufactureDate',
  dateofmanufacture: 'manufactureDate',
  dom: 'manufactureDate',
  expirydate: 'expiryDate',
  expiry: 'expiryDate',
  expirationdate: 'expiryDate',
  bestbefore: 'expiryDate',
  bestbeforedate: 'expiryDate',
  exp: 'expiryDate',
  purchasedate: 'purchaseDate',
  purchased: 'purchaseDate',
  bought: 'purchaseDate',
  date: 'purchaseDate',
  warranty: 'warrantyMonths',
  warrantymonths: 'warrantyMonths',
  warrantyperiod: 'warrantyMonths',
  notes: 'notes',
  note: 'notes',
  description: 'notes',
  price: 'price',
  rrp: 'price',
  msrp: 'price',
  cost: 'price',
  paid: 'price',
  sourceurl: 'sourceUrl',
  url: 'sourceUrl',
  link: 'sourceUrl',
  source: 'sourceUrl',
  manualurl: 'manualUrl',
  manualhref: 'manualUrl',
  guideurl: 'manualUrl',
  instructionsurl: 'manualUrl',
};

export const SPEC_LABELS = new Set(['specs', 'specifications', 'additionalproperty', 'properties']);
export const SETUP_LABELS = new Set(['setup', 'setupsteps', 'steps', 'instructions', 'manual']);
const TRACKING_PARAM = /^(utm_|fbclid$|gclid$|mc_)/i;

/** Registration and locale tokens. They are not specifications. */
const IGNORED_PARAM = /^(lang|locale|language|country|region|hl|ref|cid|campaign|token|session|redirect|return|next|id)$/i;

const MAX_SPECS = 12;
const MAX_STEPS = 8;

/** A rating plate: `220-240V~ 50-60Hz 90W`. Not a price. */
const POWER_LINE = /\d{2,4}\s*[-–]?\s*\d{0,4}\s*v\b|\b\d{2,4}\s*w\b|\bhz\b/i;

export function assign(payload: QrAssetPayload, field: keyof QrAssetPayload, raw: string): boolean {
  if (payload[field] !== undefined) return false;
  const value = tidy(raw);
  if (value === '') return false;
  if ((field === 'name' || field === 'brand' || field === 'model') && (looksLikeLocator(value) || isOpaqueToken(value))) return false;
  if (field === 'gtin') {
    const gtin = normalizeGtin(value);
    if (!gtin) return false;
    payload.gtin = gtin;
    return true;
  }
  if (field === 'batchLot') {
    if (value.length > 60 || looksLikeLocator(value)) return false;
    payload.batchLot = value;
    return true;
  }
  if (field === 'manufactureDate' || field === 'expiryDate') {
    const date = normalizeDateValue(value);
    if (!date) return false;
    payload[field] = date;
    return true;
  }
  if (field === 'manualUrl') {
    const url = httpUrl(promoteUrl(value));
    if (!url) return false;
    payload.manualUrl = url;
    return true;
  }
  if (field === 'warrantyMonths') {
    const months = warrantyMonthsFromText(value);
    if (months === undefined) return false;
    payload.warrantyMonths = months;
    return true;
  }
  if (field === 'purchaseDate') {
    const date = purchaseDateFromText(value);
    if (!date) return false;
    payload.purchaseDate = date;
    return true;
  }
  if (field === 'sourceUrl') {
    const url = httpUrl(promoteUrl(value));
    if (!url) return false;
    payload.sourceUrl = url;
    return true;
  }
  if (field === 'price') {
    const amount = moneyAmount(value);
    if (!amount) return false;
    payload.price = amount;
    return true;
  }
  if (field === 'specs' || field === 'setupSteps') return false;
  payload[field] = value;
  return true;
}

function addSpec(payload: QrAssetPayload, key: string, value: string): void {
  const name = tidy(key);
  const text = tidy(value);
  if (name === '' || text === '' || name.length > 40 || text.length > 200) return;
  if (looksLikeLocator(name)) return;
  const specs = payload.specs ?? [];
  if (specs.length >= MAX_SPECS) return;
  if (specs.some((row) => row.key.toLowerCase() === name.toLowerCase())) return;
  payload.specs = [...specs, { key: name, value: text }];
}

function addStep(payload: QrAssetPayload, raw: string): void {
  const text = tidy(raw).replace(/^\d+[.)]\s*/, '');
  if (text === '' || text.length > 240) return;
  const steps = payload.setupSteps ?? [];
  if (steps.length >= MAX_STEPS || steps.includes(text)) return;
  payload.setupSteps = [...steps, text];
}

export function readSpecBag(payload: QrAssetPayload, value: unknown): void {
  if (Array.isArray(value)) {
    for (const item of value) {
      if (!item || typeof item !== 'object') continue;
      const row = item as Record<string, unknown>;
      addSpec(payload, textOf(row.name ?? row.key ?? row.property), textOf(row.value ?? row.val));
    }
    return;
  }
  if (!value || typeof value !== 'object') return;
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    if (key.startsWith('@')) continue;
    addSpec(payload, key, textOf(raw));
  }
}

export function readSteps(payload: QrAssetPayload, value: unknown): void {
  if (typeof value === 'string') {
    for (const line of value.split(/\r?\n|\|/)) addStep(payload, line);
    return;
  }
  if (!Array.isArray(value)) return;
  for (const item of value) {
    if (typeof item === 'string') addStep(payload, item);
    else if (item && typeof item === 'object') {
      const row = item as Record<string, unknown>;
      addStep(payload, textOf(row.text ?? row.name ?? row.step));
    }
  }
}

/** Maps one query key. Short codes such as `m` and `s` become fields. Unknown tokens are not specs. */
export function applyParam(payload: QrAssetPayload, key: string, value: string): boolean {
  if (TRACKING_PARAM.test(key) || IGNORED_PARAM.test(key)) return false;
  const label = labelKey(key);
  if (label === '') return false;
  if (SETUP_LABELS.has(label)) {
    readSteps(payload, value);
    return true;
  }
  const field = FIELD_LABELS[label];
  if (field && field !== 'sourceUrl') return assign(payload, field, value);
  if (label.length <= 2) return false;
  const before = payload.specs?.length ?? 0;
  addSpec(payload, key, value);
  return (payload.specs?.length ?? 0) > before;
}

/** Model, serial and brand written as `Model:`, `Model`, `S/N` or `SN:`. An existing value is kept. */
export function absorbLabels(payload: QrAssetPayload, text: string): boolean {
  let found = false;
  const model = findModel(text);
  const serial = findSerial(text);
  const brand = findBrand(text);
  if (model && assign(payload, 'model', model)) found = true;
  if (serial && assign(payload, 'serialNumber', serial)) found = true;
  if (brand && assign(payload, 'brand', brand)) found = true;
  return found;
}

/** Voltage, frequency and wattage lines become one Power spec. They are not the price. */
export function absorbPower(payload: QrAssetPayload, text: string): boolean {
  let found = false;
  for (const line of text.split(/\r?\n/)) {
    const trimmed = tidy(line);
    if (trimmed === '' || !POWER_LINE.test(trimmed)) continue;
    if (/^(model|serial|s\/n|sn|brand|price)\b/i.test(trimmed)) continue;
    const before = payload.specs?.length ?? 0;
    addSpec(payload, 'Power', trimmed.replace(/~/g, ' '));
    if ((payload.specs?.length ?? 0) > before) found = true;
  }
  return found;
}
