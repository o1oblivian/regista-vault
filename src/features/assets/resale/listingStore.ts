import type { SQLiteDatabase } from 'expo-sqlite';

import { dbFirst, dbRun } from '@/db/query';

import { defaultForms } from './listing/defaults';
import { type ListingForms, type ListingItem, type SellerLocation } from './listing/platforms';
import { mergeListingForms, parseSellerLocation } from './listing/saved';
import { emptySeller } from './listing/seller';

const SELLER_KEY = 'listing:seller';
const formsKey = (assetId: string) => `listing:platforms:${assetId}`;

/** The suburb and postcode the owner sells from. Shared by later listings. */
export async function getSellerLocation(db: SQLiteDatabase): Promise<SellerLocation> {
  const row = await dbFirst<{ value: string }>(db, 'SELECT value FROM app_meta WHERE key = ?', [SELLER_KEY]);
  return parseSellerLocation(row?.value) ?? emptySeller();
}

export async function saveSellerLocation(db: SQLiteDatabase, location: SellerLocation): Promise<void> {
  const saved = { suburb: location.suburb.trim(), postcode: location.postcode.trim() };
  await dbRun(db, 'INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)', [SELLER_KEY, JSON.stringify(saved)]);
}

/** The three marketplace forms for one item, or fresh copy when nothing has been saved. */
export async function getListingForms(db: SQLiteDatabase, assetId: string, item: ListingItem, price: string): Promise<ListingForms> {
  const seller = await getSellerLocation(db);
  const row = await dbFirst<{ value: string }>(db, 'SELECT value FROM app_meta WHERE key = ?', [formsKey(assetId)]);
  return mergeListingForms(row?.value, defaultForms(item, price, seller));
}

export async function saveListingForms(db: SQLiteDatabase, assetId: string, forms: ListingForms): Promise<void> {
  await dbRun(db, 'INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)', [formsKey(assetId), JSON.stringify(forms)]);
}
