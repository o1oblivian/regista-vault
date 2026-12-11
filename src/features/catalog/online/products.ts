import { FunctionsHttpError } from '@supabase/supabase-js';

import { isSupabaseConfigured } from '@/config/env';
import { CatalogSearchError, createClientCatalogSearch, createClientPhotoSearch } from '@/services/productCatalogSearch';
import { getSupabase } from '@/services/supabase/client';

import { cleanListing, createProductSource, parsePhotoReply, parseServiceProducts, type ProductRequest, type ServiceResult } from './productSource';
import { lookupOpenFacts } from './openFacts';
import { lookupBarcode, OnlineSearchError, searchProductsOnline } from './upcItemDb';

/** A barcode scan gives the shared lookup a short chance, then moves on to the other catalogs. */
const BARCODE_SERVICE_MS = 2_000;

/** Calls the lookup function with the person's session (or the anon key when signed out). */
async function callService(request: ProductRequest, signal?: AbortSignal): Promise<ServiceResult> {
  const supabase = getSupabase();
  if (!supabase) return { ok: false, status: null };

  // A typed name uses the key-free catalogs. A barcode stays on the cached lookup, which already knows UPCitemdb.
  const name = request.barcode ? 'product-lookup' : 'lookup-product';
  const controller = new AbortController();
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort);
  const timer = request.barcode ? setTimeout(() => controller.abort(), BARCODE_SERVICE_MS) : undefined;
  try {
    const { data, error } = await supabase.functions.invoke(name, { body: request, signal: controller.signal });
    if (!error) return { ok: true, body: data };
    return { ok: false, status: error instanceof FunctionsHttpError ? error.context.status : null };
  } finally {
    if (timer) clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

const source = createProductSource({
  callService: isSupabaseConfigured ? callService : null,
  direct: { search: searchProductsOnline, lookup: lookupBarcode },
  fillBarcode: (barcode) => lookupOpenFacts(barcode).catch(() => null),
});

const searchCatalog = createClientCatalogSearch({
  lookup: isSupabaseConfigured ? async (query, signal) => {
    const result = await callService({ query }, signal);
    return result.ok ? parseServiceProducts(result.body) : null;
  } : undefined,
});

/**
 * A photo of exactly one product, found and checked, or undefined. It asks the lookup function first and the public
 * image sources directly when that has nothing; any failure is "no photo", never an error.
 */
export const findProductPhotoOnline = createClientPhotoSearch({
  lookup: isSupabaseConfigured ? async (title, signal) => {
    const result = await callService({ photoOf: title }, signal);
    return result.ok ? parsePhotoReply(result.body) : null;
  } : undefined,
});

/** Search UPC listings only as a last resort; a slow or rate-limited trial API cannot delay a catalog hit. */
let retryUpcAfter = 0;
export async function searchProducts(query: string) {
  try {
    const found = (await searchCatalog(query)).map(cleanListing);
    if (found.length || Date.now() < retryUpcAfter) return found;
    return await searchProductsOnline(query);
  } catch (error) {
    if (error instanceof CatalogSearchError && error.reason === 'offline') {
      throw new OnlineSearchError('offline', error.message);
    }
    if (error instanceof OnlineSearchError) {
      if (error.reason === 'offline') throw error;
      if (error.reason === 'rate_limited') retryUpcAfter = Date.now() + 60_000;
    }
    return [];
  }
}

/** Looks a scanned barcode up. Resolves to null when no provider knows it. */
export const lookupProduct = source.lookup;
