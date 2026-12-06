import type { SQLiteDatabase } from 'expo-sqlite';

import { dbFirst, dbRun } from '@/db/query';
import { ASSET_CATEGORIES, type Asset, type AssetCategory } from '@/types/asset';

/**
 * Every filed category can show an estimated resale. The figure is an estimate from the price paid and the
 * age of the item, or a number the owner typed. It is not a sale price.
 */
export function isResaleCategory(category: AssetCategory): boolean {
  return (ASSET_CATEGORIES as readonly string[]).includes(category);
}

/**
 * Share of the price paid that the estimate starts from, how much that share falls each year, and the floor.
 * A rough age curve, not a quote from a marketplace and not what the item will sell for.
 */
const RESALE_CURVE: Partial<Record<AssetCategory, { start: number; drop: number; floor: number }>> = {
  watches: { start: 0.9, drop: 0.02, floor: 0.55 },
  jewellery: { start: 0.7, drop: 0.03, floor: 0.35 },
  bags: { start: 0.62, drop: 0.04, floor: 0.25 },
  cameras: { start: 0.58, drop: 0.07, floor: 0.15 },
  tech: { start: 0.5, drop: 0.1, floor: 0.1 },
  audio: { start: 0.5, drop: 0.08, floor: 0.12 },
  appliances: { start: 0.42, drop: 0.1, floor: 0.1 },
  machinery: { start: 0.45, drop: 0.08, floor: 0.12 },
  gaming: { start: 0.48, drop: 0.1, floor: 0.1 },
  furniture: { start: 0.4, drop: 0.08, floor: 0.1 },
};
const DEFAULT_CURVE = { start: 0.45, drop: 0.08, floor: 0.1 };

/** Whole years since the purchase date. Zero when the date is missing, invalid, or still ahead. */
export function ageInYears(purchaseDate: string, today: string): number {
  const bought = Date.parse(purchaseDate);
  const now = Date.parse(today);
  if (Number.isNaN(bought) || Number.isNaN(now)) return 0;
  const days = (now - bought) / 86_400_000;
  return days <= 0 ? 0 : days / 365.25;
}

/**
 * Estimated resale in the same currency as the price paid. Zero when nothing was paid.
 * This is not a valuation and not a price the item is expected to fetch.
 */
export function estimateResale(
  asset: Pick<Asset, 'category' | 'purchasePrice' | 'purchaseDate'>,
  today: string
): number {
  if (!(asset.purchasePrice > 0)) return 0;
  const curve = RESALE_CURVE[asset.category] ?? DEFAULT_CURVE;
  const share = Math.max(curve.floor, curve.start - curve.drop * ageInYears(asset.purchaseDate, today));
  return Math.round(asset.purchasePrice * share);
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
