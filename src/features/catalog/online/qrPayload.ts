import { isValidIsoDate } from '@/lib/dates';

import { productCodeFromScan } from './scannedCode';
import { looksLikeLocator, tidy } from './textClean';

/** Fields a QR code can carry about an item. Anything missing was not in the code. */
export interface QrAssetPayload {
  name?: string;
  brand?: string;
  model?: string;
  serialNumber?: string;
  /** `YYYY-MM-DD` when the code gave a real calendar date. */
  purchaseDate?: string;
  warrantyMonths?: number;
  notes?: string;
  sourceUrl?: string;
  /** Labelled pairs the code actually carried, such as `Weight: 4 kg`. */
  specs?: { key: string; value: string }[];
  /** Steps the code listed under Setup, Steps or Instructions. */
  setupSteps?: string[];
}

const FIELD_LABELS: Record<string, keyof QrAssetPayload> = {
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
  serial: 'serialNumber',
  serialnumber: 'serialNumber',
  sn: 'serialNumber',
  s: 'serialNumber',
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
  sourceurl: 'sourceUrl',
  url: 'sourceUrl',
  link: 'sourceUrl',
  source: 'sourceUrl',
};

/** WIFI, contact and map codes are not items. They stay as a note instead of a name. */
const NOT_A_PRODUCT = /^(https?:\/\/|WIFI:|mailto:|tel:|geo:|MECARD:|BEGIN:VCARD|BEGIN:VCALENDAR)/i;
const SPEC_LABELS = new Set(['specs', 'specifications', 'additionalproperty', 'properties']);
const SETUP_LABELS = new Set(['setup', 'setupsteps', 'steps', 'instructions', 'manual']);
const TRACKING_PARAM = /^(utm_|fbclid$|gclid$|mc_)/i;
/** Registration and locale tokens. They are not specifications. */
const IGNORED_PARAM = /^(lang|locale|language|country|region|hl|ref|cid|campaign|token|session|redirect|return|next|id)$/i;
const MAX_SPECS = 12;
const MAX_STEPS = 8;

function labelKey(label: string): string {
  return label.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function textOf(value: unknown): string {
  if (typeof value === 'string') return tidy(value);
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return '';
}

/** A positive warranty length, from a number of months or a number of years. */
function warrantyMonthsFromText(value: string): number | undefined {
  const text = tidy(value).toLowerCase();
  const months = text.match(/^(\d{1,3})(?:\s*(?:months?|mos?\.?))?$/);
  if (months) {
    const count = Number(months[1]);
    return count >= 1 && count <= 120 ? count : undefined;
  }
  const years = text.match(/^(\d{1,2})\s*years?$/);
  if (years) {
    const count = Number(years[1]) * 12;
    return count >= 1 && count <= 120 ? count : undefined;
  }
  return undefined;
}

/** `YYYY-MM-DD` or a day-first date. Anything else is left unset. */
function purchaseDateFromText(value: string): string | undefined {
  const text = tidy(value);
  if (isValidIsoDate(text)) return text;
  const parts = text.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  if (!parts) return undefined;
  const iso = `${parts[3]}-${parts[2].padStart(2, '0')}-${parts[1].padStart(2, '0')}`;
  return isValidIsoDate(iso) ? iso : undefined;
}

function httpUrl(value: string): string | undefined {
  try {
    const url = new URL(value.trim());
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}

/** `example.com/register?m=1` is the same link as one that already has a scheme. */
function promoteUrl(text: string): string {
  if (/^https?:\/\//i.test(text)) return text;
  if (/^[a-z0-9.-]+\.[a-z]{2,}([/?#]|$)/i.test(text)) return `https://${text}`;
  return text;
}

/** Strips a wrapping quote or space so a code that starts with punctuation still parses. */
function tidyRaw(raw: string): string {
  let text = raw.replace(/^\uFEFF/, '').trim();
  for (let i = 0; i < 3; i += 1) {
    const next = text.replace(/^[\s"'`“”‘’<>]+|[\s"'`“”‘’<>]+$/g, '').trim();
    if (next === text) break;
    text = next;
  }
  return text;
}

function assign(payload: QrAssetPayload, field: keyof QrAssetPayload, raw: string): boolean {
  if (payload[field] !== undefined) return false;
  const value = tidy(raw);
  if (value === '') return false;
  if (field === 'name' && looksLikeLocator(value)) return false;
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

function readSpecBag(payload: QrAssetPayload, value: unknown): void {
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

function readSteps(payload: QrAssetPayload, value: unknown): void {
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
function applyParam(payload: QrAssetPayload, key: string, value: string): boolean {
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

function fromRecord(record: Record<string, unknown>): QrAssetPayload | null {
  const payload: QrAssetPayload = {};
  let found = false;
  for (const [key, raw] of Object.entries(record)) {
    const label = labelKey(key);
    if (SPEC_LABELS.has(label)) {
      readSpecBag(payload, raw);
      found = true;
      continue;
    }
    if (SETUP_LABELS.has(label)) {
      readSteps(payload, raw);
      found = true;
      continue;
    }
    const field = FIELD_LABELS[label];
    if (field && assign(payload, field, textOf(raw))) found = true;
  }
  return found || payload.specs || payload.setupSteps ? payload : null;
}

function fromJson(text: string): QrAssetPayload | null {
  if (!text.startsWith('{') && !text.startsWith('[')) return null;
  try {
    const data: unknown = JSON.parse(text);
    const record = Array.isArray(data) ? data[0] : data;
    if (!record || typeof record !== 'object') return null;
    return fromRecord(record as Record<string, unknown>);
  } catch {
    return null;
  }
}

function fromLines(text: string): QrAssetPayload | null {
  const payload: QrAssetPayload = {};
  let found = false;
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (/^https?:\/\//i.test(trimmed) || /^[a-z0-9.-]+\.[a-z]{2,}([/?#]|$)/i.test(trimmed)) {
      const url = httpUrl(promoteUrl(trimmed));
      if (url && !payload.sourceUrl) payload.sourceUrl = url;
      found = true;
      continue;
    }
    const match = trimmed.match(/^([^:=]{1,40})\s*[:=]\s*(.+)$/);
    if (!match) continue;
    if (applyParam(payload, match[1], match[2])) found = true;
  }
  return found ? payload : null;
}

function fromUrl(text: string): QrAssetPayload | null {
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return null;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  const payload: QrAssetPayload = { sourceUrl: url.toString() };
  for (const [key, value] of url.searchParams) applyParam(payload, key, value);
  return payload;
}

function fromQuery(text: string): QrAssetPayload | null {
  const body = text.startsWith('?') ? text.slice(1) : text;
  if (!/^[A-Za-z0-9_.-]+=/.test(body)) return null;
  const payload: QrAssetPayload = {};
  let found = false;
  for (const [key, value] of new URLSearchParams(body)) {
    if (applyParam(payload, key, value)) found = true;
  }
  return found ? payload : null;
}

/**
 * Reads an item out of a scanned QR payload.
 * JSON, labelled lines (`Model:`, `S/N:`), short registration params (`m`, `s`) and URL query params
 * all map onto the same fields. A plain sentence becomes the name. A link or a raw query is never the name.
 * A barcode number is left empty so the product lookup can still run.
 */
export function parseQrAssetPayload(rawData: string): QrAssetPayload {
  const text = tidyRaw(rawData);
  // A bare product barcode stays empty so the lookup can run. It is not an item name.
  if (text === '' || productCodeFromScan(text) === text) return {};
  return fromJson(text) ?? fromUrl(promoteUrl(text)) ?? fromQuery(text) ?? fromLines(text) ?? fallback(text);
}

function fallback(text: string): QrAssetPayload {
  if (NOT_A_PRODUCT.test(text) || looksLikeLocator(text)) {
    const url = httpUrl(promoteUrl(text));
    return url ? { sourceUrl: url } : { notes: text };
  }
  const cleaned = tidy(text);
  if (cleaned === '') return {};
  return cleaned.length <= 80 ? { name: cleaned } : { notes: cleaned };
}

/** True when the code named the item, not only a product barcode or a bare link. */
export function qrHasIdentity(payload: QrAssetPayload): boolean {
  return Boolean(
    payload.name ||
      payload.brand ||
      payload.model ||
      payload.serialNumber ||
      payload.purchaseDate ||
      payload.warrantyMonths ||
      payload.notes ||
      payload.specs?.length ||
      payload.setupSteps?.length
  );
}

/** Route params for the manual entry form. Empty fields are omitted so the form keeps its own defaults. */
export function qrFormParams(payload: QrAssetPayload): Record<string, string> {
  const params: Record<string, string> = {};
  if (payload.name) params.name = payload.name;
  if (payload.brand) params.brand = payload.brand;
  if (payload.model) params.modelNumber = payload.model;
  if (payload.serialNumber) params.serialNumber = payload.serialNumber;
  if (payload.purchaseDate) params.purchaseDate = payload.purchaseDate;
  if (payload.warrantyMonths) params.warrantyMonths = String(payload.warrantyMonths);
  if (payload.notes) params.notes = payload.notes;
  if (payload.sourceUrl) params.sourceUrl = payload.sourceUrl;
  return params;
}
