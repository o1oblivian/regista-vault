import type { SQLiteDatabase } from 'expo-sqlite';

import { lookupWithCache } from '@/features/catalog/online/barcodeCache';
import { fetchPageText } from '@/features/catalog/online/fetchPage';
import { lookupProduct, searchProducts } from '@/features/catalog/online/products';
import { rememberedListing, rememberedListingsFor } from '@/features/catalog/online/rememberedListings';

import type { ScanDeps } from './scanTypes';

/**
 * The lookups the form and the Add screen use. What the owner has filed before is asked first: it is instant, works
 * offline, and carries the owner's own corrections. A page, a search or a catalog sheet that fails is quietly nothing,
 * so a scan can still be saved. The barcode lookup is the exception: it rejects, so the scan can say the catalog was
 * busy or out of reach instead of reporting that the product does not exist.
 */
export function scanDeps(db: SQLiteDatabase): ScanDeps {
  return {
    lookupBarcode: async (code) =>
      (await rememberedListing(db, code)) ?? (await lookupWithCache(db, code, lookupProduct))?.product ?? null,
    fetchPage: async (url) => {
      try {
        return await fetchPageText(url);
      } catch {
        return null;
      }
    },
    searchProducts: async (query) => {
      const remembered = await rememberedListingsFor(db, query);
      try {
        return [...remembered, ...(await searchProducts(query))];
      } catch {
        return remembered;
      }
    },
  };
}
