import type { SQLiteDatabase } from 'expo-sqlite';

import { dbFirst, dbRun } from '@/db/query';
import type { Asset, AssetCategory } from '@/types/asset';

/** Categories with an active second-hand market, where a resale check is worth offering. */
export const RESALE_CATEGORIES: readonly AssetCategory[] = ['watches', 'cameras', 'tech', 'audio', 'bags', 'machinery'];

export function isResaleCategory(category: AssetCategory): boolean {
  return RESALE_CATEGORIES.includes(category);
}

/** Brand, model and reference, without repeating a word. Falls back to the name when there is no model. */
export function resaleQuery(asset: Pick<Asset, 'brand' | 'modelNumber' | 'name'>): string {
  const parts = [asset.brand, asset.modelNumber.trim() === '' ? asset.name : asset.modelNumber]
    .join(' ')
    .split(/\s+/)
    .filter(Boolean);
  const seen = new Set<string>();
  return parts.filter((word) => !seen.has(word.toLowerCase()) && seen.add(word.toLowerCase())).join(' ');
}

/** Where to look at what similar items actually sold for: Chrono24 for watches, eBay sold listings otherwise. */
export function resaleSearchUrl(asset: Pick<Asset, 'brand' | 'modelNumber' | 'name' | 'category'>): string {
  const query = encodeURIComponent(resaleQuery(asset));
  return asset.category === 'watches'
    ? `https://www.chrono24.com.au/search/index.htm?query=${query}`
    : `https://www.ebay.com.au/sch/i.html?_nkw=${query}&LH_Sold=1&LH_Complete=1`;
}

export function resaleSourceLabel(category: AssetCategory): string {
  return category === 'watches' ? 'Chrono24' : 'eBay sold listings';
}

/** What the owner estimated an item would fetch, on a date. */
export interface ResaleEstimate {
  /** ISO `YYYY-MM-DD`. */
  at: string;
  /** Whole dollars and cents, AUD. */
  value: number;
}

/** The estimate as a share of the price paid, rounded to a whole percent. Null when there is no price. */
export function retentionPercent(purchasePrice: number, value: number): number | null {
  return purchasePrice > 0 ? Math.round((value / purchasePrice) * 100) : null;
}

/** Parses a typed dollar amount such as "$1,250.50". Null when it is not a positive number. */
export function parseDollars(text: string): number | null {
  const cleaned = text.replace(/[$,\s]/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const value = Number(cleaned);
  return value > 0 ? value : null;
}

const key = (assetId: string) => `resale:${assetId}`;

function parseHistory(raw: string | undefined): ResaleEstimate[] {
  try {
    const data: unknown = JSON.parse(raw ?? '[]');
    if (!Array.isArray(data)) return [];
    return data.filter(
      (entry): entry is ResaleEstimate =>
        typeof entry === 'object' && entry !== null && typeof entry.at === 'string' && typeof entry.value === 'number'
    );
  } catch {
    return [];
  }
}

/** Every estimate recorded for the item, oldest first. Kept in `app_meta`, so no table was added for it. */
export async function getResaleHistory(db: SQLiteDatabase, assetId: string): Promise<ResaleEstimate[]> {
  const row = await dbFirst<{ value: string }>(db, 'SELECT value FROM app_meta WHERE key = ?', [key(assetId)]);
  return parseHistory(row?.value);
}

/** Records an estimate. A second one on the same day replaces the first. */
export async function addResaleEstimate(
  db: SQLiteDatabase,
  assetId: string,
  estimate: ResaleEstimate
): Promise<ResaleEstimate[]> {
  const history = (await getResaleHistory(db, assetId)).filter((entry) => entry.at !== estimate.at);
  history.push(estimate);
  history.sort((a, b) => a.at.localeCompare(b.at));
  await dbRun(db, 'INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)', [key(assetId), JSON.stringify(history)]);
  return history;
}
