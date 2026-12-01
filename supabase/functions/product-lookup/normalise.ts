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
}

export const MAX_PRODUCTS = 12;
const MAX_QUERY_LENGTH = 80;

function text(value: unknown): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
}

function secureImage(value: unknown): string | undefined {
  const candidates = Array.isArray(value) ? value : [value];
  const found = candidates.find((image): image is string => typeof image === 'string' && /^https:\/\//i.test(image.trim()));
  return found?.trim();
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
    products.push({
      id,
      title,
      brand: text(raw.brand),
      model: text(raw.model),
      categoryPath: text(raw.category),
      imageUrl: secureImage(raw.images),
    });
  }
  return products;
}

/** Open Food Facts answers a barcode with a single `product`, and only knows packaged food and drink. */
export function parseOpenFoodFacts(body: unknown): Product[] {
  const payload = body as { status?: unknown; code?: unknown; product?: Record<string, unknown> } | null;
  const product = payload?.product;
  if (!product || payload?.status === 0) return [];

  const title = text(product.product_name);
  const id = text(payload?.code) || text(product.code);
  if (title === '' || id === '') return [];

  // "Nestle, Milo" lists the brand first.
  const brand = text(product.brands).split(',')[0]?.trim() ?? '';
  return [
    {
      id,
      title: brand !== '' && !title.toLowerCase().startsWith(brand.toLowerCase()) ? `${brand} ${title}` : title,
      brand,
      model: '',
      categoryPath: text(product.categories),
      imageUrl: secureImage(product.image_front_url) ?? secureImage(product.image_url),
    },
  ];
}

/** Joins the providers' answers in the order given, dropping repeats by barcode and then by title. */
export function mergeProducts(lists: readonly (readonly Product[])[]): Product[] {
  const ids = new Set<string>();
  const titles = new Set<string>();
  const merged: Product[] = [];

  for (const product of lists.flat()) {
    const title = product.title.toLowerCase();
    if (ids.has(product.id) || titles.has(title)) continue;
    ids.add(product.id);
    titles.add(title);
    merged.push(product);
    if (merged.length >= MAX_PRODUCTS) break;
  }
  return merged;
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
