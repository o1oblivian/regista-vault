// The pure part of the product lookup: reading provider answers into one shape, merging them, and naming
// cache entries. No Deno or network code lives here, so the app's test run can exercise it directly.

export interface Product {
  /** EAN or UPC barcode, stable per product. */
  id: string;
  title: string;
  brand: string;
  model: string;
  /** The provider's category trail, such as "Electronics > Audio > Speakers". May be empty. */
  categoryPath: string;
  /** Always https; absent when the listing has no secure image. */
  imageUrl?: string;
  /** A short description from the catalog, when it sent one. */
  description?: string;
  /** Regista category id, when the free catalogs could infer one. */
  category?: string;
  /** Usual warranty for that category, in months. */
  warrantyMonths?: number;
}

export const MAX_PRODUCTS = 12;
const MAX_QUERY_LENGTH = 80;

function text(value: unknown): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
}

const LOGO = /(?:logo|icon|sprite|spacer|pixel|badge|placeholder|brandlogo|avatar)(?:[^a-z0-9]|$)/i;
const THUMB = /(?:thumb|thumbnail|small|tiny)/i;
const HIGH = /(?:high|large|original|zoom|full|packshot|front_)/i;

function scoreUrl(url: string, width: number): number {
  if (!/^https:\/\//i.test(url)) return -1;
  if (/\.svg(?:$|\?)/i.test(url) || LOGO.test(url)) return -1;
  let score = 10;
  if (THUMB.test(url)) score = 3;
  if (HIGH.test(url)) score += 15;
  const sized = url.match(/(\d{3,4})(?:x|_)(\d{3,4})/);
  const lone = url.match(/(\d{3,4})(?=\.(?:jpe?g|png|webp))/i);
  if (sized) score += Math.min(Number(sized[1]), Number(sized[2])) / 80;
  else if (lone) score += Math.min(Number(lone[1]), 2000) / 100;
  else if (!THUMB.test(url)) score += 12;
  if (width > 1) score += Math.min(width, 2400) / 40;
  return score;
}

function collectImages(value: unknown, into: { url: string; width: number }[]): void {
  if (typeof value === 'string') {
    const url = value.trim();
    if (url) into.push({ url, width: 0 });
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) collectImages(item, into);
    return;
  }
  if (!value || typeof value !== 'object') return;
  const record = value as Record<string, unknown>;
  const url = typeof record.url === 'string' ? record.url.trim() : typeof record.contentUrl === 'string' ? record.contentUrl.trim() : '';
  const widthValue = typeof record.width === 'number' ? record.width : Number(record.width);
  if (url) into.push({ url, width: Number.isFinite(widthValue) ? widthValue : 0 });
  for (const nested of Object.values(record)) {
    if (nested && typeof nested === 'object') collectImages(nested, into);
  }
}

function bestHttpsImage(value: unknown): string | undefined {
  const candidates: { url: string; width: number }[] = [];
  collectImages(value, candidates);
  let best: { url: string; score: number } | null = null;
  for (const candidate of candidates) {
    const score = scoreUrl(candidate.url, candidate.width);
    if (score <= 0) continue;
    if (!best || score > best.score) best = { url: candidate.url, score };
  }
  return best?.url;
}

function clip(value: string): string | undefined {
  if (value === '') return undefined;
  return value.length > 240 ? `${value.slice(0, 237).trimEnd()}...` : value;
}

/** UPCitemdb's `items` array. Entries without a title or barcode are dropped. */
export function parseUpcItems(body: unknown): Product[] {
  const items = (body as { items?: unknown } | null)?.items;
  if (!Array.isArray(items)) return [];

  const products: Product[] = [];
  for (const raw of items as Record<string, unknown>[]) {
    const title = text(raw?.title);
    const id = text(raw?.ean) || text(raw?.upc);
    if (title === '' || id === '') continue;
    const imageUrl = bestHttpsImage(raw.images);
    const description = clip(text(raw.description));
    products.push({
      id,
      title,
      brand: text(raw.brand),
      model: text(raw.model),
      categoryPath: text(raw.category),
      ...(imageUrl ? { imageUrl } : {}),
      ...(description ? { description } : {}),
    });
  }
  return products;
}

function fillInto(target: Product, extra: Product): Product {
  const imageUrl = bestHttpsImage([target.imageUrl, extra.imageUrl]);
  const description = target.description || extra.description;
  const category = target.category || extra.category;
  const warrantyMonths = target.warrantyMonths ?? extra.warrantyMonths;
  return {
    id: target.id || extra.id,
    title: target.title || extra.title,
    brand: target.brand || extra.brand,
    model: target.model || extra.model,
    categoryPath: target.categoryPath || extra.categoryPath,
    ...(imageUrl ? { imageUrl } : {}),
    ...(description ? { description } : {}),
    ...(category ? { category } : {}),
    ...(warrantyMonths != null ? { warrantyMonths } : {}),
  };
}

/** Joins the providers' answers in the order given. A later hit fills gaps on the same barcode or title. */
export function mergeProducts(lists: readonly (readonly Product[])[]): Product[] {
  const byId = new Map<string, number>();
  const byTitle = new Map<string, number>();
  const merged: Product[] = [];

  for (const product of lists.flat()) {
    const title = product.title.toLowerCase();
    const existing = byId.get(product.id) ?? byTitle.get(title);
    if (existing !== undefined) {
      merged[existing] = fillInto(merged[existing]!, product);
      continue;
    }
    if (merged.length >= MAX_PRODUCTS) continue;
    const index = merged.length;
    merged.push(product);
    byId.set(product.id, index);
    byTitle.set(title, index);
  }
  return merged;
}

/** One Open Food Facts-style body. A miss (`status` other than 1) is null. */
export function parseOpenFacts(body: unknown): Product | null {
  if (!body || typeof body !== 'object') return null;
  const root = body as { status?: unknown; product?: unknown };
  if (root.status !== 1 || !root.product || typeof root.product !== 'object') return null;
  const product = root.product as Record<string, unknown>;
  const title = text(product.product_name) || text(product.product_name_en) || text(product.generic_name);
  const id = text(product.code);
  if (title === '' || id === '') return null;
  const generic = text(product.generic_name);
  const ingredients = text(product.ingredients_text);
  const description = clip(generic && generic.toLowerCase() !== title.toLowerCase() ? generic : ingredients);
  const imageUrl = bestHttpsImage([product.selected_images, product.image_front_url, product.image_url]);
  return {
    id,
    title,
    brand: text(product.brands).split(',')[0]?.trim() ?? '',
    model: '',
    categoryPath: text(product.categories).split(',')[0]?.trim() ?? '',
    ...(imageUrl ? { imageUrl } : {}),
    ...(description ? { description } : {}),
  };
}

export function isBarcode(value: string): boolean {
  return /^\d{8,14}$/.test(value.trim());
}

/** Lower-cased, single-spaced and capped, so "Sonos  Era" and "sonos era" share one cache entry. */
export function normaliseQuery(value: string): string {
  return value.replace(/\s+/g, ' ').trim().toLowerCase().slice(0, MAX_QUERY_LENGTH);
}

export function cacheKey(kind: 'search' | 'barcode', value: string): string {
  return `${kind}:${kind === 'barcode' ? value.trim() : normaliseQuery(value)}`;
}
