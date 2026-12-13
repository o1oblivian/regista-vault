import type { SQLiteDatabase } from 'expo-sqlite';

import { dbFirst, dbRun } from '@/db/query';
import { gtinKey } from '@/lib/identifiers';

import { cleanListing } from './productSource';
import { fillProduct, type OnlineProduct } from './upcItemDb';

/**
 * One entry per product, however the pack prints it: a UPC-A and the same number as an EAN-13 with a leading zero
 * share a key, so a product scanned on one phone's reader is not asked for again when another reports it the other way.
 */
const key = (barcode: string) => `barcode:${gtinKey(barcode) || barcode.trim()}`;

function parseProduct(raw: string | undefined): OnlineProduct | null {
  try {
    const data = JSON.parse(raw ?? 'null') as Partial<OnlineProduct> | null;
    if (!data || typeof data.id !== 'string' || typeof data.title !== 'string') return null;
    return {
      id: data.id,
      title: data.title,
      brand: typeof data.brand === 'string' ? data.brand : '',
      model: typeof data.model === 'string' ? data.model : '',
      categoryPath: typeof data.categoryPath === 'string' ? data.categoryPath : '',
      imageUrl: typeof data.imageUrl === 'string' ? data.imageUrl : undefined,
      ...(typeof data.description === 'string' && data.description !== '' ? { description: data.description } : {}),
    };
  } catch {
    return null;
  }
}

export async function getCachedProduct(db: SQLiteDatabase, barcode: string): Promise<OnlineProduct | null> {
  const read = (k: string) => dbFirst<{ value: string }>(db, 'SELECT value FROM app_meta WHERE key = ?', [k]);
  // Entries saved before keys were normalised sit under the number exactly as it was scanned.
  const row = (await read(key(barcode))) ?? (await read(`barcode:${barcode.trim()}`));
  // A product saved before entities were decoded still holds `&amp;` and a shop's search text. Clean it on the way out.
  const saved = parseProduct(row?.value);
  return saved ? cleanListing(saved) : null;
}

export async function cacheProduct(db: SQLiteDatabase, barcode: string, product: OnlineProduct): Promise<void> {
  await dbRun(db, 'INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)', [key(barcode), JSON.stringify(product)]);
}

/**
 * Looks a scanned barcode up on this device first, so a product scanned before works offline and costs no
 * request. A saved product with no photo is asked again, so a later catalog photo can fill it in.
 * A product that nobody knows is not cached.
 */
export async function lookupWithCache(
  db: SQLiteDatabase,
  barcode: string,
  remote: (barcode: string) => Promise<OnlineProduct | null>
): Promise<{ product: OnlineProduct; fromCache: boolean } | null> {
  const cached = await getCachedProduct(db, barcode);
  if (cached?.imageUrl) return { product: cached, fromCache: true };
  let product: OnlineProduct | null = null;
  try {
    product = await remote(barcode);
  } catch (error) {
    if (cached) return { product: cached, fromCache: true };
    throw error;
  }
  const merged = fillProduct(cached, product);
  if (!merged) return null;
  if (product) await cacheProduct(db, barcode, merged);
  return { product: merged, fromCache: !product && cached !== null };
}
