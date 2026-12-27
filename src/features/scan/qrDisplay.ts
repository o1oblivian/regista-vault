/**
 * What a parsed QR code means for the item form: whether it names the item, the name to show, and the route params.
 */

import { looksLikeLocator } from '@/features/catalog/online/textClean';

import { looksLikeStreetAddress } from './label/address';
import { type QrAssetPayload } from './qrFields';
import { parseQrAssetPayload } from './qrPayload';
import { isOpaqueToken } from './scannedCode';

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

const HOST_LABELS = new Set([
  'google',
  'bing',
  'yahoo',
  'localhost',
  'amazon',
  'ebay',
  'www',
  'shop',
  'store',
  'products',
  'product',
  'collections',
  'collection',
  'categories',
  'category',
  'items',
  'item',
  'catalog',
  'catalogue',
  'browse',
  'search',
  'deals',
  'bit',
  'tinyurl',
  'goo',
  'lnkd',
  'short',
  'link',
  'aka',
]);

/** A short name from a product host (`ninjakitchen.com` → `Ninjakitchen`), for a QR that named nothing else. */
export function domainLabel(url: string | undefined): string | undefined {
  if (!url) return undefined;
  try {
    const host = new URL(url).hostname.replace(/^www\./, '');
    const label = host.split('.').find((part) => part.length >= 3 && !HOST_LABELS.has(part.toLowerCase()));
    if (!label) return undefined;
    return label.charAt(0).toUpperCase() + label.slice(1);
  } catch {
    return undefined;
  }
}

function filled(value: string | undefined): string | undefined {
  const text = value?.trim() ?? '';
  if (text === '' || looksLikeLocator(text) || looksLikeStreetAddress(text) || isOpaqueToken(text)) return undefined;
  return text;
}

/**
 * Fills a blank name, brand, model or serial from a QR payload.
 * A name already read from the label or a catalog stays. A raw URL is never the name, and neither is a redirect
 * slug (`/Vmdmx`, `/a8Kp2`). A URL that names nothing leaves the name blank so the product page can supply it.
 * Structured text (`Model:`, `S/N:`, `Ninja DB351SDANZ`) still fills the form.
 */
export function withQrDisplayName<T extends { name?: string; brand?: string; modelNumber?: string; serialNumber?: string }>(
  source: string,
  scan: T
): T {
  const payload = parseQrAssetPayload(source);
  const domain = domainLabel(payload.sourceUrl);
  const brand = filled(scan.brand) ?? filled(payload.brand) ?? (domain && !isOpaqueToken(domain) ? domain : undefined);
  const modelNumber = filled(scan.modelNumber) ?? filled(payload.model);
  const serialNumber = filled(scan.serialNumber) ?? filled(payload.serialNumber);
  const current = filled(scan.name);
  const explicit = filled(payload.name);
  const combined = [brand, modelNumber].filter(Boolean).join(' ');
  const urlOnly = Boolean(payload.sourceUrl) && !explicit;
  const name = current ?? explicit ?? (modelNumber ? combined : undefined) ?? (urlOnly ? undefined : combined || brand || modelNumber || serialNumber);
  return {
    ...scan,
    ...(name ? { name } : {}),
    ...(brand ? { brand } : {}),
    ...(modelNumber ? { modelNumber } : {}),
    ...(serialNumber ? { serialNumber } : {}),
  };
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
  if (payload.price) params.price = payload.price;
  if (payload.sourceUrl) params.sourceUrl = payload.sourceUrl;
  const specs = [...(payload.specs ?? [])];
  const addRow = (key: string, value: string | undefined) => {
    if (!value || specs.some((row) => row.key.toLowerCase() === key.toLowerCase())) return;
    specs.push({ key, value });
  };
  addRow('Barcode', payload.gtin);
  addRow('Batch / PO', payload.batchLot);
  addRow('Manufacture date', payload.manufactureDate);
  addRow('Expiry', payload.expiryDate);
  addRow('Manual', payload.manualUrl);
  if (specs.length > 0) params.specsJson = JSON.stringify(specs);
  return params;
}
