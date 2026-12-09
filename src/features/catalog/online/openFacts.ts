import { bestHttpsImage } from './productImage';
import { cleanProductTitle } from './textClean';
import { fillProduct, type OnlineProduct } from './upcItemDb';

/** Free public catalogs. Tried only when the first barcode source has no usable product photo. */
const HOSTS = [
  'https://world.openfoodfacts.org',
  'https://world.openbeautyfacts.org',
  'https://world.openproductsfacts.org',
];

const FIELDS = 'code,product_name,product_name_en,generic_name,brands,categories,image_url,image_front_url,selected_images,ingredients_text';

function text(value: unknown): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
}

function clip(value: string): string | undefined {
  const trimmed = value.trim();
  if (trimmed === '') return undefined;
  return trimmed.length > 240 ? `${trimmed.slice(0, 237).trimEnd()}...` : trimmed;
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
  let best: OnlineProduct | null = null;
  for (const host of HOSTS) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetchImpl(`${host}/api/v2/product/${encodeURIComponent(code)}.json?fields=${FIELDS}`, {
        headers: { Accept: 'application/json', 'User-Agent': 'Regista/1.0 (barcode lookup)' },
        signal: controller.signal,
      });
      if (response.ok) {
        const parsed = parseOpenFactsBody(await response.json());
        if (parsed) {
          best = fillProduct(best, parsed);
          if (best?.imageUrl) return best;
        }
      }
    } catch {
      // This catalog missed. The next one can still answer.
    } finally {
      clearTimeout(timer);
    }
  }
  return best;
}
