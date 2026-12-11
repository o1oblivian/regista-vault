import { cleanText } from '@/lib/htmlText';

import { cleanProductTitle } from './textClean';
import { fillProduct, type OnlineProduct } from './upcItemDb';

/** What the app asks the lookup service. Exactly one of the three is set. */
export interface ProductRequest {
  query?: string;
  barcode?: string;
  /** The brand and model name of a product to find a verified photo of. */
  photoOf?: string;
}

/** The service's `{ photo }` answer: an https address, or null when it found none or sent something else. */
export function parsePhotoReply(body: unknown): string | null {
  const photo = (body as { photo?: unknown } | null)?.photo;
  return typeof photo === 'string' && /^https:\/\//i.test(photo) ? photo : null;
}

/** How a call to the service ended: an answer, or a failure that says whether it was HTTP or the network. */
export type ServiceResult =
  | { ok: true; body: unknown }
  | { ok: false; status: number | null };

export interface ProductSourceDeps {
  /** Calls the service. Null when the app has no backend configured. */
  callService: ((request: ProductRequest) => Promise<ServiceResult>) | null;
  /** The direct, free lookup used when there is no service or it fails. */
  direct: {
    search: (query: string) => Promise<OnlineProduct[]>;
    lookup: (barcode: string) => Promise<OnlineProduct | null>;
  };
  /** A second catalog used when the first barcode answer has no product photo. */
  fillBarcode?: (barcode: string) => Promise<OnlineProduct | null>;
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

/** Words the service passed on from a web page: entities decoded and markup removed. */
function prose(value: unknown): string {
  return cleanText(text(value));
}

/**
 * A listing from any catalog with its words made fit to show: entities decoded, markup removed, and a page title's
 * shop and search-engine text taken off. Applied where results reach the app, so a cached or shared-file result
 * is cleaned the same way as a fresh one.
 */
export function cleanListing(product: OnlineProduct): OnlineProduct {
  return {
    ...product,
    title: cleanProductTitle(product.title) || product.title,
    brand: cleanText(product.brand),
    model: cleanText(product.model),
    categoryPath: cleanText(product.categoryPath),
    ...(product.description ? { description: cleanText(product.description) } : {}),
  };
}

/** Reads the service's `{ products }` defensively, keeping only entries with a title and an id. */
export function parseServiceProducts(body: unknown): OnlineProduct[] | null {
  const products = (body as { products?: unknown } | null)?.products;
  if (!Array.isArray(products)) return null;

  return (products as Record<string, unknown>[])
    .filter((raw) => text(raw?.id) !== '' && text(raw?.title) !== '')
    .map((raw) => ({
      id: text(raw.id),
      title: cleanProductTitle(text(raw.title)),
      brand: prose(raw.brand),
      model: prose(raw.model),
      categoryPath: prose(raw.categoryPath),
      imageUrl: /^https:\/\//i.test(text(raw.imageUrl)) ? text(raw.imageUrl) : undefined,
      ...(prose(raw.description) ? { description: prose(raw.description) } : {}),
      ...(text(raw.category) ? { category: text(raw.category) } : {}),
      ...(typeof raw.warrantyMonths === 'number' && Number.isFinite(raw.warrantyMonths)
        ? { warrantyMonths: raw.warrantyMonths }
        : {}),
    }))
    .filter((item) => item.title !== '');
}

/**
 * Product search and barcode lookup with one rule: use the shared service (cached, no daily cap for the
 * person) when there is one, and if it cannot answer, fall back to the direct lookup rather than fail.
 * The direct lookup's own error is the one reported, because that is the last thing tried.
 */
export function createProductSource({ callService, direct, fillBarcode }: ProductSourceDeps) {
  async function viaService(request: ProductRequest): Promise<OnlineProduct[] | null> {
    if (!callService) return null;
    try {
      const result = await callService(request);
      return result.ok ? parseServiceProducts(result.body) : null;
    } catch {
      return null;
    }
  }

  return {
    async search(query: string): Promise<OnlineProduct[]> {
      return (await viaService({ query })) ?? direct.search(query);
    },

    async lookup(barcode: string): Promise<OnlineProduct | null> {
      const products = await viaService({ barcode });
      let primary: OnlineProduct | null = null;
      // The direct catalog could not be asked (rate limit, no connection). A second catalog may still know the code,
      // so that is tried first; if it knows nothing either, the failure is reported rather than a false "not found".
      let unanswered: unknown = null;
      if (products) primary = products[0] ?? null;
      else {
        try {
          primary = await direct.lookup(barcode);
        } catch (error) {
          if (!fillBarcode) throw error;
          unanswered = error;
          primary = null;
        }
      }
      const rich = Boolean(primary?.title && primary.imageUrl && primary.brand);
      if (!fillBarcode || rich) return primary;
      let filled: OnlineProduct | null = primary;
      try {
        filled = fillProduct(primary, await fillBarcode(barcode));
      } catch {
        filled = primary;
      }
      if (!filled && unanswered) throw unanswered;
      return filled;
    },
  };
}
