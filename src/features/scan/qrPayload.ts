import { looksLikeLocator, tidy } from '@/features/catalog/online/textClean';

import {
  FIELD_LABELS,
  type QrAssetPayload,
  SETUP_LABELS,
  SPEC_LABELS,
  absorbLabels,
  absorbPower,
  applyParam,
  assign,
  readSpecBag,
  readSteps,
} from './qrFields';
import { httpUrl, labelKey, promoteUrl, textOf, tidyRaw } from './qrValues';
import { judgeScan } from './scanVerdict';
import { digitalLinkParts, gs1Parts, isLabelCode, productCodeFromScan } from './scannedCode';

/** WIFI, contact and map codes are not items. They stay as a note instead of a name. */
const NOT_A_PRODUCT = /^(https?:\/\/|WIFI:|mailto:|tel:|geo:|MECARD:|BEGIN:VCARD|BEGIN:VCALENDAR)/i;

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
      if (url) {
        if (!payload.sourceUrl) payload.sourceUrl = url;
        try {
          const parsed = new URL(url);
          for (const [key, value] of parsed.searchParams) {
            if (applyParam(payload, key, value)) found = true;
          }
        } catch {
          // The line is still kept as the source when it is a real address.
        }
      }
      found = true;
      continue;
    }
    const match = trimmed.match(/^([^:=]{1,40})\s*[:=]\s*(.+)$/);
    if (!match) continue;
    if (applyParam(payload, match[1], match[2])) found = true;
  }
  if (absorbLabels(payload, text)) found = true;
  if (absorbPower(payload, text)) found = true;
  return found ? payload : null;
}

/** A label photographed as plain lines, with or without colons. */
function fromLooseLabel(text: string): QrAssetPayload | null {
  const payload: QrAssetPayload = {};
  const found = absorbLabels(payload, text) || absorbPower(payload, text);
  return found ? payload : null;
}

function fromUrl(text: string): QrAssetPayload | null {
  const head = text.split(/\r?\n/, 1)[0] ?? '';
  let url: URL;
  try {
    url = new URL(head);
  } catch {
    return null;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  const payload: QrAssetPayload = { sourceUrl: url.toString() };
  for (const [key, value] of url.searchParams) applyParam(payload, key, value);
  // A GS1 Digital Link names this very unit: its GTIN, serial, lot, part and dates.
  const link = digitalLinkParts(url);
  if (link.gtin && !payload.gtin) payload.gtin = link.gtin;
  if (link.serial && !payload.serialNumber) payload.serialNumber = link.serial;
  if (link.part && !payload.model) payload.model = link.part;
  if (link.manufactureDate && !payload.manufactureDate) payload.manufactureDate = link.manufactureDate;
  if (link.expiryDate && !payload.expiryDate) payload.expiryDate = link.expiryDate;
  if (link.lot) {
    if (!payload.batchLot) payload.batchLot = link.lot;
    if (!payload.specs?.some((row) => row.key === 'Batch / PO')) {
      payload.specs = [...(payload.specs ?? []), { key: 'Batch / PO', value: link.lot }];
    }
  }
  return payload;
}

/** A GS1 element string: the serial (AI 21) names the unit, the lot (AI 10) goes to Batch / PO, and dates/part stay separate. */
function fromGs1(text: string): QrAssetPayload | null {
  const parts = gs1Parts(text);
  if (!parts) return null;
  const payload: QrAssetPayload = { gtin: parts.gtin };
  if (parts.serial) payload.serialNumber = parts.serial;
  if (parts.part) payload.model = parts.part;
  if (parts.manufactureDate) payload.manufactureDate = parts.manufactureDate;
  if (parts.expiryDate) payload.expiryDate = parts.expiryDate;
  if (parts.lot) {
    payload.batchLot = parts.lot;
    payload.specs = [{ key: 'Batch / PO', value: parts.lot }];
  }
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
  // A Wi-Fi password, a sign-in secret or a contact card is not an item, and none of it may be kept as one.
  if (judgeScan(text).kind !== 'product') return {};
  // The product, serial and lot a Data Matrix or Aztec mark carries as a GS1 element string.
  const element = fromGs1(text);
  if (element) return element;
  // An element string whose product number fails its check digit was misread. Its brackets are not an item name.
  if (/^\(\d{2,4}\)\S|^\](?:d2|C1|e0|Q3|z\d)/i.test(text)) return {};
  // Item JSON that has no item fields in it is not a name.
  if (/^\{|^\[\s*[{"]/.test(text)) return fromJson(text) ?? {};
  // A label can be a registration link plus more lines. The link must not swallow the lines under it.
  const linesFirst = /\r?\n/.test(text) ? fromLines(text) : null;
  return fromJson(text) ?? linesFirst ?? fromUrl(promoteUrl(text)) ?? fromQuery(text) ?? fromLines(text) ?? fromLooseLabel(text) ?? fallback(text);
}

/**
 * True when photographed label text carries a model, a serial, or a rating (power) line.
 * A plain caption is not enough to leave the camera.
 */
export function ocrLabelIsUseful(text: string): boolean {
  const payload = parseQrAssetPayload(text);
  return Boolean(payload.model || payload.serialNumber || payload.specs?.length);
}

function fallback(text: string): QrAssetPayload {
  if (NOT_A_PRODUCT.test(text) || looksLikeLocator(text)) {
    const url = httpUrl(promoteUrl(text));
    return url ? { sourceUrl: url } : { notes: text };
  }
  const cleaned = tidy(text);
  if (cleaned === '') return {};
  // A carton or plate code is the model, not the item's name.
  if (isLabelCode(cleaned)) return { model: cleaned };
  return cleaned.length <= 80 ? { name: cleaned } : { notes: cleaned };
}
