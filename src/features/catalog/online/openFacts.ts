import { cleanText } from '@/lib/htmlText';

import { bestHttpsImage } from './productImage';
import { cleanProductTitle, clipAtWord } from './textClean';
import { fillProduct, type OnlineProduct } from './upcItemDb';

/** Free public catalogs. Tried only when the first barcode source has no usable product photo. */
const HOSTS = [
  'https://world.openfoodfacts.org',
  'https://world.openbeautyfacts.org',
  'https://world.openproductsfacts.org',
];

const FIELDS = 'code,product_name,product_name_en,generic_name,brands,categories,image_url,image_front_url,selected_images,ingredients_text';
/** Each catalog is asked at once. A scan does not wait on them one after another. */
const FACTS_TIMEOUT_MS = 2_000;

function text(value: unknown): string {
  return typeof value === 'string' ? cleanText(value) : '';
}

function clip(value: string): string | undefined {
  const trimmed = clipAtWord(value, 240, '...');
  return trimmed === '' ? undefined : trimmed;
}

/** One Open Food Facts-style body. A miss (`status` other than 1) is null. */
export function parseOpenFactsBody(body: unknown): OnlineProduct | null {
  if (!body || typeof body !== 'object') return null;
  const root = body as { status?: unknown; product?: unknown };
  if (root.status !== 1 || !root.product || typeof root.product !== 'object') return null;
  const product = root.product as Record<string, unknown>;
  const title = cleanProductTitle(text(product.product_name) || text(product.product_name_en) || text(product.generic_name));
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

type FetchLike = (url: string, init?: { headers?: Record<string, string>; signal?: AbortSignal }) => Promise<{
  ok: boolean;
  status: number;
  json: () => Promise<unknown>;
}>;

/**
 * Asks the open product catalogs for a barcode. The first answer that includes a photo wins.
 * A miss or a network error resolves to null so the item can still be created.
 */
export async function lookupOpenFacts(
  barcode: string,
  fetchImpl: FetchLike = fetch as unknown as FetchLike
): Promise<OnlineProduct | null> {
  const code = barcode.trim();
  if (!/^\d{8,14}$/.test(code)) return null;
  const answers = await Promise.all(
    HOSTS.map(async (host) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), FACTS_TIMEOUT_MS);
      try {
        const response = await fetchImpl(`${host}/api/v2/product/${encodeURIComponent(code)}.json?fields=${FIELDS}`, {
          headers: { Accept: 'application/json', 'User-Agent': 'Regista/1.0 (barcode lookup)' },
          signal: controller.signal,
        });
        if (!response.ok) return null;
        return parseOpenFactsBody(await response.json());
      } catch {
        return null;
      } finally {
        clearTimeout(timer);
      }
    })
  );
  let best: OnlineProduct | null = null;
  for (const parsed of answers) best = fillProduct(best, parsed);
  return best;
}
