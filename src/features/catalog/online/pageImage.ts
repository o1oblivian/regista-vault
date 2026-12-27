import { isStoreBoilerplate, looksLikeLocator, productTitleParts, tidy } from './textClean';

/**
 * Getting a product's photo out of a web page the person is looking at. The page is opened in an in-app browser;
 * a small script reports the pictures on it (or the one that was tapped), and these functions decide which is the
 * product and which is a logo, an icon or an advert. The same script reads the product's name, brand and model.
 * Pure, so the choosing can be tested without a browser.
 */
export type PageImageSource = 'product' | 'meta' | 'page';

export interface PageImage {
  url: string;
  /** Natural size in pixels. 0 when the page does not say (a structured-data or social-card picture). */
  width: number;
  height: number;
  source: PageImageSource;
  alt: string;
  /** How far down the page it sits, in pixels. */
  top: number;
  /** Displayed area in CSS pixels. 0 when the page did not measure it (a social card or structured-data picture). */
  area?: number;
}

/** What the open product page says about the item. Empty strings mean the page did not say. */
export interface PageDetails {
  name: string;
  brand: string;
  model: string;
  url: string;
}

export type PageMessage =
  | { type: 'images'; title: string; url: string; images: PageImage[]; details: PageDetails }
  | { type: 'picked'; url: string; page: string; alt: string; details: PageDetails }
  | { type: 'details'; details: PageDetails }
  | { type: 'pickMiss' };

const EMPTY_DETAILS: PageDetails = { name: '', brand: '', model: '', url: '' };
const NOT_A_BRAND_HOST =
  /^(?:google|bing|duckduckgo|yahoo|localhost|m|shop|store|www|products?|collections?|categor(?:y|ies)|items?|catalog(?:ue)?s?|browse|search|deals)$/i;

/** A trailing "| Saucony", or a style code sitting after a bar, comes off the product name. */
function splitStoreOrCode(title: string): { title: string; code?: string } {
  const pieces = title.split(/\s*\|\s*/).map((part) => part.trim()).filter(Boolean);
  if (pieces.length < 2) return { title };
  const tail = pieces[pieces.length - 1] ?? '';
  const head = pieces.slice(0, -1).join(' | ');
  if (head.length < 3) return { title };
  if (/^[A-Za-z0-9][A-Za-z0-9._-]{2,}$/.test(tail) && /\d/.test(tail)) return { title: head, code: tail };
  if (!/\d/.test(tail) && tail.split(/\s+/).length <= 3) return { title: head };
  return { title };
}

function brandFromHost(url: string): string {
  try {
    const host = new URL(url).hostname.replace(/^www\./i, '');
    const label = host.split('.')[0] ?? '';
    if (label.length < 2 || NOT_A_BRAND_HOST.test(label)) return '';
    return label.charAt(0).toUpperCase() + label.slice(1);
  } catch {
    return '';
  }
}

/** The name, brand, model and page address, cleaned the same way a catalog title is. */
export function cleanPageDetails(raw: { name?: string; brand?: string; model?: string; url?: string }): PageDetails {
  const url = /^https?:\/\//i.test(raw.url?.trim() ?? '') ? (raw.url ?? '').trim() : '';
  let title = tidy(raw.name ?? '');
  const codes: string[] = [];
  title = title.replace(/\[([A-Za-z0-9][A-Za-z0-9._-]{2,})\]/g, (_whole, code: string) => {
    codes.push(code);
    return ' ';
  });
  const split = splitStoreOrCode(title);
  title = split.title;
  let model = tidy(raw.model ?? '') || codes[0] || split.code || '';
  const named = productTitleParts(title);
  const name = named.title && !looksLikeLocator(named.title) && !isStoreBoilerplate(named.title) ? named.title : '';
  let brand = tidy(raw.brand ?? '');
  if (!brand || looksLikeLocator(brand) || brand.length > 40) {
    // A shop's address is not a brand. A maker's own site is, when the product is named after it.
    const host = brandFromHost(url);
    brand = host && name.toLowerCase().includes(host.toLowerCase()) ? host : '';
  }
  if (model && (looksLikeLocator(model) || model.toLowerCase() === name.toLowerCase())) model = '';
  return { name, brand, model, url };
}

/** Removes campaign and click-tracking query parameters from a product page address. */
export function stripTrackingParams(url: string): string {
  try {
    const parsed = new URL(url);
    for (const key of [...parsed.searchParams.keys()]) {
      if (/^(?:utm_|gclid|gclsrc|gad_|gbraid|wbraid|srsltid|fbclid|msclkid|mc_|_ga)/i.test(key)) parsed.searchParams.delete(key);
    }
    return parsed.toString();
  } catch {
    return url;
  }
}
export function fieldsFromPage(
  existing: Record<string, string>,
  details: PageDetails | null,
  photo?: string
): Record<string, string> {
  const next = { ...existing };
  const blank = (key: string) => (next[key] ?? '').trim() === '';
  if (photo) next.photo = photo;
  if (!details) return next;
  if (blank('name') && details.name) next.name = details.name;
  if (blank('brand') && details.brand) next.brand = details.brand;
  if (blank('modelNumber') && details.model) next.modelNumber = details.model;
  if (blank('sourceUrl') && details.url) next.sourceUrl = stripTrackingParams(details.url);
  return next;
}

/** The smallest picture worth keeping. Anything less looks soft once it fills the photo frame. */
export const MIN_SIDE = 200;

export const MAX_CANDIDATES = 40;

const FLAT_SOURCES: readonly PageImageSource[] = ['product', 'meta', 'page'];

/** Words in an address or file name that mark a picture as page furniture and not a photo of the product. */
const FURNITURE =
  /(?:^|[/_\-.])(logo|sprite|icon|icons|favicon|avatar|banner|badge|placeholder|spacer|pixel|blank|loader|loading|flag|payment|visa|mastercard|paypal|amex|star|stars|rating|social|facebook|twitter|instagram|youtube|tiktok|pinterest|appstore|googleplay|qr|captcha|tracking|beacon|sizing|swatch|overlay)(?:[/_\-.@0-9]|$)/i;

/** A relative or protocol-relative picture address, as an absolute http(s) URL. Anything else is empty. */
export function absoluteImageUrl(url: string, pageUrl: string): string {
  const raw = url.trim();
  if (raw === '' || /^data:/i.test(raw) || /^blob:/i.test(raw)) return '';
  try {
    const abs = new URL(raw, pageUrl);
    if (abs.protocol !== 'http:' && abs.protocol !== 'https:') return '';
    return abs.href;
  } catch {
    return '';
  }
}

/**
 * The highest-resolution address in a srcset, or `src` when the set is empty.
 * Width descriptors (`1600w`) outrank pixel densities (`2x`). Relative addresses are resolved against the page.
 */
export function largestImageUrl(src: string, srcset: string, pageUrl: string): string {
  let best = absoluteImageUrl(src, pageUrl);
  let bestWeight = 0;
  for (const part of srcset.split(',')) {
    const bits = part.trim().split(/\s+/);
    const candidate = absoluteImageUrl(bits[0] ?? '', pageUrl);
    if (!candidate) continue;
    const desc = bits[1] ?? '';
    let weight = 1;
    if (/w$/i.test(desc)) weight = Number.parseInt(desc, 10) || 1;
    else if (/x$/i.test(desc)) weight = Math.round((Number.parseFloat(desc) || 1) * 1000);
    if (weight >= bestWeight) {
      best = candidate;
      bestWeight = weight;
    }
  }
  return best;
}

/** A picture the app can download: a plain web address that is not an inline blob, a vector or an animation. */
export function isDownloadableImageUrl(url: string): boolean {
  if (!/^https?:\/\//i.test(url)) return false;
  const path = url.split(/[?#]/, 1)[0].toLowerCase();
  return !/\.(?:svg|gif|ico)$/.test(path);
}

const SEARCH_URL = 'https://www.google.com/search?q=';

/**
 * What to open for what was typed in the address field: a full address as it is, something that looks like a site
 * (`sony.com/headphones`) with https in front, and anything else as a web search.
 */
export function webAddress(input: string): string {
  const text = input.trim();
  if (text === '') return '';
  if (/^https?:\/\/\S+$/i.test(text)) return text;
  if (/^[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:[/?#]\S*)?$/i.test(text)) return `https://${text}`;
  return `${SEARCH_URL}${encodeURIComponent(text)}`;
}

/** The typed words when they are a search (what the product is called), and nothing when they are a web address. */
export function searchPhrase(input: string): string {
  const text = input.trim();
  return text !== '' && webAddress(text).startsWith(SEARCH_URL) ? text : '';
}

function words(text: string): string[] {
  return (text.toLowerCase().match(/[a-z0-9]{3,}/g) ?? []).filter((word, index, all) => all.indexOf(word) === index);
}

function usable(image: PageImage): boolean {
  if (!isDownloadableImageUrl(image.url)) return false;
  if (FURNITURE.test(image.url)) return false;
  const known = image.width > 0 && image.height > 0;
  if (!known) return true;
  if (Math.min(image.width, image.height) < MIN_SIDE) return false;
  const ratio = image.width / image.height;
  return ratio >= 0.4 && ratio <= 2.5;
}

function pixelArea(image: PageImage): number {
  if (image.area && image.area > 0) return image.area;
  if (image.width > 0 && image.height > 0) return image.width * image.height;
  return 0;
}

/**
 * The picture most likely to be the product itself, or null when the page has none worth using.
 * The largest visible product photo wins. A social-card or structured-data picture is used only when the page
 * has no photo large enough to crop. Logos, icons, sizing badges, vectors and anything small are never chosen.
 */
export function pickBestImage(images: readonly PageImage[], query = ''): PageImage | null {
  const wanted = words(query);
  const seen = new Set<string>();
  const usableImages: PageImage[] = [];
  for (const image of images) {
    if (seen.has(image.url)) continue;
    seen.add(image.url);
    if (!usable(image)) continue;
    usableImages.push(image);
  }
  const pictured = usableImages.filter((image) => pixelArea(image) >= MIN_SIDE * MIN_SIDE);
  const pool = pictured.length > 0 ? pictured : usableImages.filter((image) => image.source !== 'page');
  let best: PageImage | null = null;
  let bestArea = -1;
  let bestTie = -Infinity;
  for (const image of pool) {
    const area = pixelArea(image);
    const described = words(`${image.alt} ${image.url}`);
    const tie = wanted.filter((word) => described.includes(word)).length * 10 + (image.source === 'product' ? 2 : image.source === 'meta' ? 1 : 0);
    if (area > bestArea || (area === bestArea && tie > bestTie)) {
      best = image;
      bestArea = area;
      bestTie = tie;
    }
  }
  return best;
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function count(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.round(value) : 0;
}

/** Reads what the script in the page sent back. Anything that is not a message from it is ignored. */
export function parsePageMessage(raw: string): PageMessage | null {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof data !== 'object' || data === null) return null;
  const message = data as Record<string, unknown>;

  const details = readDetails(message.details);
  if (message.type === 'details') return { type: 'details', details };
  if (message.type === 'pickMiss') return { type: 'pickMiss' };
  if (message.type === 'picked') {
    const url = text(message.url);
    return url === '' ? null : { type: 'picked', url, page: text(message.page), alt: text(message.alt), details };
  }
  if (message.type !== 'images' || !Array.isArray(message.images)) return null;

  const images: PageImage[] = [];
  for (const entry of message.images.slice(0, MAX_CANDIDATES)) {
    if (typeof entry !== 'object' || entry === null) continue;
    const item = entry as Record<string, unknown>;
    const url = text(item.url);
    const source = FLAT_SOURCES.find((option) => option === item.source);
    if (url === '' || !source) continue;
    images.push({
      url,
      width: count(item.width),
      height: count(item.height),
      source,
      alt: text(item.alt),
      top: count(item.top),
      ...(count(item.area) > 0 ? { area: count(item.area) } : {}),
    });
  }
  return { type: 'images', title: text(message.title), url: text(message.url), images, details };
}

function readDetails(value: unknown): PageDetails {
  if (typeof value !== 'object' || value === null) return EMPTY_DETAILS;
  const raw = value as Record<string, unknown>;
  return cleanPageDetails({
    name: text(raw.name),
    brand: text(raw.brand),
    model: text(raw.model),
    url: text(raw.url),
  });
}
