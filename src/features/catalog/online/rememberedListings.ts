import type { SQLiteDatabase } from 'expo-sqlite';

import { recallByQuery, recallProduct, type RememberedProduct } from '@/db/repositories/productMemory';
import { CATEGORY_LABELS } from '@/features/assets/categories';

import { getCachedProduct } from './barcodeCache';
import type { OnlineProduct } from './upcItemDb';

/** A product this phone has filed before, shaped like a catalog listing so the scan treats it the same way. */
function listingFrom(id: string, mine: RememberedProduct, imageUrl: string | undefined): OnlineProduct {
  return {
    id,
    title: mine.name,
    brand: mine.brand,
    model: mine.modelNumber,
    // Names the category in words, so the scan files the item where the owner filed it last time.
    categoryPath: CATEGORY_LABELS[mine.category],
    ownCategory: mine.category,
    ...(imageUrl ? { imageUrl } : {}),
  };
}

/**
 * The product the owner filed under this barcode, as a listing, or null. A photo a catalog gave for the same barcode
 * earlier is reused from the local cache; nothing here touches the network.
 */
export async function rememberedListing(db: SQLiteDatabase, barcode: string): Promise<OnlineProduct | null> {
  const mine = await recallProduct(db, { barcode }).catch(() => null);
  if (!mine) return null;
  const cached = await getCachedProduct(db, barcode).catch(() => null);
  return listingFrom(barcode, mine, cached?.imageUrl);
}

/** Products the owner filed whose model number appears in a search, as listings to put ahead of the search's own. */
export async function rememberedListingsFor(db: SQLiteDatabase, query: string): Promise<OnlineProduct[]> {
  const mine = await recallByQuery(db, query).catch(() => null);
  return mine ? [listingFrom(`mine:${query}`, mine, undefined)] : [];
}
