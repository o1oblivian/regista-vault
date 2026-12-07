import { fetchPageText } from './fetchPage';
import { tidy } from './textClean';

/**
 * Open Icecat's public demo shop. It reaches the free open catalog only.
 * No API token is sent: Icecat's own manual says a token must stay off the device.
 */
const SHOP = 'openicecat-live';
const ENDPOINT = 'https://live.icecat.biz/api';
const MAX_SPECS = 12;

export interface CatalogQuery {
  gtin?: string;
  brand?: string;
  model?: string;
}

/** What Open Icecat actually returned. Missing fields were not in the sheet. */
export interface CatalogSheet {
  name?: string;
  brand?: string;
  model?: string;
  /** A category name from the sheet, used only to pick a local category when the words match. */
  categoryName?: string;
  imageUrl?: string;
  specs: { key: string; value: string }[];
  manualUrl?: string;
}

/** The Open Icecat request for a GTIN, or a brand plus model. Anything else is not a valid ask. */
export function icecatRequestUrl(query: CatalogQuery): string | null {
  const gtin = query.gtin?.trim() ?? '';
  const brand = query.brand?.trim() ?? '';
  const model = query.model?.trim() ?? '';
  if (gtin === '' && (brand === '' || model === '')) return null;
  const params = new URLSearchParams({
    lang: 'EN',
    shopname: SHOP,
    content: 'generalinfo,image,gallery,featuregroups,multimedia',
  });
  if (brand !== '' && model !== '') {
    params.set('Brand', brand);
    params.set('ProductCode', model);
  }
  if (gtin !== '') params.set('GTIN', gtin);
  return `${ENDPOINT}?${params.toString()}`;
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function https(value: unknown): string | undefined {
  const raw = text(value).trim();
  return /^https:\/\//i.test(raw) ? raw : undefined;
}

function plain(value: unknown): string {
  return tidy(text(value).replace(/<[^>]+>/g, ' '));
}

function named(value: unknown): string {
  if (typeof value === 'string') return plain(value);
  if (!value || typeof value !== 'object') return '';
  return plain((value as { Value?: unknown }).Value);
}

function icecatImage(data: Record<string, unknown>, logo: string | undefined): string | undefined {
  const gallery = Array.isArray(data.Gallery) ? data.Gallery : [];
  const shots = gallery.filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object');
  const usable = shots.filter((item) => !/brandlogo/i.test(text(item.Type)));
  const preferred =
    usable.find((item) => /productimage|packshot/i.test(text(item.Type))) ??
    usable.find((item) => item.IsMain === 'Y') ??
    usable[0];
  const fromGallery = preferred ? (https(preferred.Pic) ?? https(preferred.Pic500x500)) : undefined;
  if (fromGallery && fromGallery !== logo) return fromGallery;
  if (shots.length > 0 && usable.length === 0) return undefined;
  const image = data.Image;
  if (!image || typeof image !== 'object') return undefined;
  const pic = image as Record<string, unknown>;
  const high = https(pic.HighPic) ?? https(pic.Pic500x500);
  return high && high !== logo ? high : undefined;
}

function icecatSpecs(value: unknown): CatalogSheet['specs'] {
  if (!Array.isArray(value)) return [];
  const specs: CatalogSheet['specs'] = [];
  for (const group of value) {
    if (!group || typeof group !== 'object') continue;
    const features = (group as { Features?: unknown }).Features;
    if (!Array.isArray(features)) continue;
    for (const feature of features) {
      if (!feature || typeof feature !== 'object') continue;
      const row = feature as { PresentationValue?: unknown; LocalValue?: unknown; Value?: unknown; Feature?: unknown };
      const featureName = row.Feature && typeof row.Feature === 'object' ? (row.Feature as { Name?: unknown }).Name : undefined;
      const key = named(featureName);
      const detail = plain(row.PresentationValue) || plain(row.LocalValue) || plain(row.Value);
      if (key === '' || detail === '' || /^(-|n\/?a|none)$/i.test(detail)) continue;
      if (key.length > 40 || detail.length > 80) continue;
      if (specs.some((item) => item.key.toLowerCase() === key.toLowerCase())) continue;
      specs.push({ key, value: detail });
      if (specs.length >= MAX_SPECS) return specs;
    }
  }
  return specs;
}

function icecatManual(info: Record<string, unknown>, multimedia: unknown): string | undefined {
  const listed = https(info.ManualPDFURL);
  if (listed) return listed;
  if (!Array.isArray(multimedia)) return undefined;
  for (const item of multimedia) {
    if (!item || typeof item !== 'object') continue;
    const row = item as { Type?: unknown; URL?: unknown; Size?: unknown };
    if (text(row.Type).toLowerCase() !== 'manual pdf') continue;
    if (text(row.Size) === '0') continue;
    const url = https(row.URL);
    if (url) return url;
  }
  return undefined;
}

/** Reads one Open Icecat JSON body. An error envelope or an empty sheet is a miss. */
export function parseIcecatSheet(body: unknown): CatalogSheet | null {
  if (!body || typeof body !== 'object') return null;
  const root = body as { msg?: unknown; data?: unknown };
  if (root.msg !== 'OK' || !root.data || typeof root.data !== 'object') return null;
  const data = root.data as Record<string, unknown>;
  const info = data.GeneralInfo && typeof data.GeneralInfo === 'object' ? (data.GeneralInfo as Record<string, unknown>) : {};
  const logo = https(info.BrandLogo);
  const category = info.Category && typeof info.Category === 'object' ? (info.Category as { Name?: unknown }).Name : undefined;
  const sheet: CatalogSheet = {
    name: plain(info.Title) || undefined,
    brand: plain(info.Brand) || undefined,
    model: plain(info.BrandPartCode) || undefined,
    categoryName: named(category) || undefined,
    imageUrl: icecatImage(data, logo),
    specs: icecatSpecs(data.FeaturesGroups),
    manualUrl: icecatManual(info, data.Multimedia),
  };
  if (!sheet.name && !sheet.brand && !sheet.model && !sheet.imageUrl && sheet.specs.length === 0 && !sheet.manualUrl) return null;
  return sheet;
}

/** Asks Open Icecat on this device's connection. A miss, a timeout, or a closed catalog returns null. */
export async function lookupIcecat(query: CatalogQuery, fetchImpl?: typeof fetch): Promise<CatalogSheet | null> {
  const url = icecatRequestUrl(query);
  if (!url) return null;
  const body = await fetchPageText(url, fetchImpl as unknown as Parameters<typeof fetchPageText>[1]);
  if (!body) return null;
  try {
    return parseIcecatSheet(JSON.parse(body) as unknown);
  } catch {
    return null;
  }
}
