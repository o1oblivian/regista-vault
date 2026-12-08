import type { SQLiteDatabase } from 'expo-sqlite';

import { lookupWithCache } from './barcodeCache';
import { fetchPageText } from './fetchPage';
import { lookupProduct, searchProducts } from './products';
import type { ScanDeps } from './scanResolution';

/** The lookups the form and the Add screen use. Each one fails quietly so a scan can still be saved. */
export function scanDeps(db: SQLiteDatabase): ScanDeps {
  return {
    lookupBarcode: async (code) => {
      try {
        return (await lookupWithCache(db, code, lookupProduct))?.product ?? null;
      } catch {
        return null;
      }
    },
    fetchPage: async (url) => {
      try {
        return await fetchPageText(url);
      } catch {
        return null;
      }
    },
    searchProducts: async (query) => {
      try {
        return await searchProducts(query);
      } catch {
        return [];
      }
    },
  };
}
