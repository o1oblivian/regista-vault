import { FunctionsHttpError } from '@supabase/supabase-js';

import { isSupabaseConfigured } from '@/config/env';
import { getSupabase } from '@/services/supabase/client';

import { createProductSource, type ProductRequest, type ServiceResult } from './productSource';
import { createCombinedSearch } from './combinedSearch';
import { lookupOpenFacts } from './openFacts';
import { lookupBarcode, searchProductsOnline } from './upcItemDb';
import { searchWikipedia } from './wikipediaSearch';

/** Calls the `product-lookup` Edge Function with the person's session (or the anon key when signed out). */
async function callService(request: ProductRequest): Promise<ServiceResult> {
  const supabase = getSupabase();
  if (!supabase) return { ok: false, status: null };

  const { data, error } = await supabase.functions.invoke('product-lookup', { body: request });
  if (!error) return { ok: true, body: data };
  return { ok: false, status: error instanceof FunctionsHttpError ? error.context.status : null };
}

const source = createProductSource({
  callService: isSupabaseConfigured ? callService : null,
  direct: { search: searchProductsOnline, lookup: lookupBarcode },
  fillBarcode: (barcode) => lookupOpenFacts(barcode).catch(() => null),
});

/** Live product search for the Add screen. Rejects with an `OnlineSearchError` when nothing could answer. */
export const searchProducts = createCombinedSearch({ barcodes: source.search, wikipedia: searchWikipedia });
/** Looks a scanned barcode up. Resolves to null when no provider knows it. */
export const lookupProduct = source.lookup;
