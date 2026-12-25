import type { SQLiteDatabase } from 'expo-sqlite';

import { dbFirst, dbRun } from '@/db/query';
import { isVaultLocked } from '@/db/vaultSession';
import { isVaultItem, vaultItemSql } from '@/domain/vault/vaultPrivacy';
import { gtinKey } from '@/lib/identifiers';
import { ASSET_CATEGORIES, type AssetCategory } from '@/types/asset';

/**
 * What this phone has learned about the products its owner has filed. When an item is saved, its barcode and model
 * are remembered with the name, brand and category as they were last left, so scanning the same pack again fills the
 * form at once, offline, with the owner's own corrections rather than a catalog's guess. It is also the only help for
 * a barcode no catalog lists, such as a shop's own brand. Kept on this device only, in the same small key and value
 * store as the barcode cache, so it needs no new table and is never sent anywhere.
 */
export interface RememberedProduct {
  name: string;
  brand: string;
  modelNumber: string;
  category: AssetCategory;
  /** Set when the item it was learned from is in the Vault. It is not recalled while the Vault is locked. */
  vault?: true;
}

const PREFIX = 'mine:';

/** A barcode as digits, so `0194252098431` and `194252098431` are the same product. Empty when it is not one. */
function barcodeKey(barcode: string | undefined): string {
  const digits = gtinKey(barcode);
  return digits !== '' ? `${PREFIX}code:${digits}` : '';
}

/** A model number with its punctuation and case removed. Needs a digit and four characters to be worth keying on. */
function modelKey(model: string | undefined): string {
  const flat = (model ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
  return flat.length >= 4 && /\d/.test(flat) ? `${PREFIX}model:${flat}` : '';
}

function parse(raw: string | undefined): RememberedProduct | null {
  try {
    const data = JSON.parse(raw ?? 'null') as Partial<RememberedProduct> | null;
    if (!data || typeof data.name !== 'string' || data.name.trim() === '') return null;
    if (!ASSET_CATEGORIES.includes(data.category as AssetCategory)) return null;
    return {
      name: data.name,
      brand: typeof data.brand === 'string' ? data.brand : '',
      modelNumber: typeof data.modelNumber === 'string' ? data.modelNumber : '',
      category: data.category as AssetCategory,
      ...(data.vault === true ? { vault: true as const } : {}),
    };
  } catch {
    return null;
  }
}

async function read(db: SQLiteDatabase, key: string): Promise<RememberedProduct | null> {
  if (key === '') return null;
  const row = await dbFirst<{ value: string }>(db, 'SELECT value FROM app_meta WHERE key = ?', [key]);
  const found = parse(row?.value);
  if (!found || !isVaultLocked()) return found;
  if (found.vault || isVaultItem(found)) return null;
  // Products remembered before the mark existed are checked against the items themselves.
  const held = await dbFirst(db, `SELECT 1 AS held FROM assets a WHERE a.name = ? AND ${vaultItemSql('a')} LIMIT 1`, [found.name]);
  return held ? null : found;
}

/** Remembers a product under its barcode and its model number, replacing what was remembered before. */
export async function rememberProduct(
  db: SQLiteDatabase,
  keys: { barcode?: string; modelNumber?: string },
  product: RememberedProduct
): Promise<void> {
  if (product.name.trim() === '') return;
  const value = JSON.stringify({
    name: product.name.trim(),
    brand: product.brand.trim(),
    modelNumber: product.modelNumber.trim(),
    category: product.category,
    ...(product.vault ? { vault: true } : {}),
  });
  for (const key of [barcodeKey(keys.barcode), modelKey(keys.modelNumber)]) {
    if (key !== '') await dbRun(db, 'INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)', [key, value]);
  }
}

/** The product last filed under this barcode, or under this model number when the barcode is not known. */
export async function recallProduct(
  db: SQLiteDatabase,
  keys: { barcode?: string; modelNumber?: string }
): Promise<RememberedProduct | null> {
  return (await read(db, barcodeKey(keys.barcode))) ?? (await read(db, modelKey(keys.modelNumber)));
}

/** The most words of a search worth trying as model numbers. */
const MAX_QUERY_WORDS = 8;

/** A remembered product whose model number appears among the words of a search such as "Saucony S101835-1003". */
export async function recallByQuery(db: SQLiteDatabase, query: string): Promise<RememberedProduct | null> {
  for (const word of query.split(/\s+/).slice(0, MAX_QUERY_WORDS)) {
    const found = await read(db, modelKey(word));
    if (found) return found;
  }
  return null;
}

/** What a saved item teaches the memory: its barcode (a "Barcode" spec), model, name, brand and category. */
export async function rememberFromItem(
  db: SQLiteDatabase,
  item: { name: string; brand: string; modelNumber: string; category: AssetCategory; recordClass?: string; specs: Record<string, string> }
): Promise<void> {
  const entries = Object.entries(item.specs);
  // Demo data is not the owner's own knowledge of a product.
  if (entries.some(([key, value]) => key.toLowerCase() === 'source' && /^demo data$/i.test(value.trim()))) return;
  const barcode = entries.find(([key]) => key.trim().toLowerCase() === 'barcode')?.[1];
  await rememberProduct(
    db,
    { barcode, modelNumber: item.modelNumber },
    { name: item.name, brand: item.brand, modelNumber: item.modelNumber, category: item.category, ...(isVaultItem(item) ? { vault: true as const } : {}) }
  );
}
