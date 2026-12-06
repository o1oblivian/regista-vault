import type { SQLiteDatabase } from 'expo-sqlite';

import { dbFirst, dbRun } from '@/db/query';
import type { Asset, AssetCategory } from '@/types/asset';

import { resaleQuery } from './resale';

/** Where a prepared listing can be handed off. Regista does not publish the listing itself. */
export const MARKETPLACES = [
  { id: 'ebay', name: 'eBay', createUrl: 'https://www.ebay.com.au/sl/sell', titleMax: 80 },
  { id: 'facebook', name: 'Facebook Marketplace', createUrl: 'https://www.facebook.com/marketplace/create/', titleMax: 100 },
  { id: 'depop', name: 'Depop', createUrl: 'https://www.depop.com/sell', titleMax: 150 },
  { id: 'gumtree', name: 'Gumtree', createUrl: 'https://www.gumtree.com.au/postad', titleMax: 50 },
] as const;

export type MarketplaceId = (typeof MARKETPLACES)[number]['id'];

export const LISTING_CONDITIONS = [
  { value: 'new', label: 'New' },
  { value: 'used', label: 'Used' },
  { value: 'parts', label: 'For parts' },
] as const;

export type ListingCondition = (typeof LISTING_CONDITIONS)[number]['value'] | '';

export interface ListingDraft {
  title: string;
  description: string;
  condition: ListingCondition;
  /** Australian postcode. eBay asks for one before a listing can be published. */
  postcode: string;
  /** Suburb or town. Facebook Marketplace and Gumtree ask where the item is. */
  place: string;
}

const SIZE_CATEGORIES: readonly AssetCategory[] = ['footwear', 'bags', 'eyewear'];
const EMAIL = /\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b/i;
const PHONE = /\b(?:\+61|0)(?:4\d{8}|[2378]\d{8})\b/;

export function marketplaceById(id: MarketplaceId): (typeof MARKETPLACES)[number] {
  const found = MARKETPLACES.find((entry) => entry.id === id);
  if (!found) throw new Error(`Unknown marketplace ${id}`);
  return found;
}

/** A starting listing from the item. Condition and postcode stay empty until the owner sets them. */
export function defaultListing(asset: Pick<Asset, 'brand' | 'modelNumber' | 'name' | 'location' | 'serialNumber' | 'purchaseDate'>): ListingDraft {
  const year = /^\d{4}/.test(asset.purchaseDate) ? asset.purchaseDate.slice(0, 4) : '';
  const description = [
    asset.name.trim(),
    asset.modelNumber.trim() ? `Model ${asset.modelNumber.trim()}.` : '',
    asset.serialNumber?.trim() ? `Serial ${asset.serialNumber.trim()}.` : '',
    year ? `Bought ${year}.` : '',
  ]
    .filter(Boolean)
    .join(' ');
  return {
    title: resaleQuery(asset).slice(0, 80),
    description,
    condition: '',
    postcode: '',
    place: asset.location.trim(),
  };
}

/**
 * What still fails that marketplace's listing rules. An empty list means the prepared listing can be shared.
 * Sharing still does not publish it; the marketplace can reject it.
 */
export function listingGaps(
  marketplace: MarketplaceId,
  asset: Pick<Asset, 'photoUrl' | 'brand' | 'category' | 'specs'>,
  draft: ListingDraft,
  price: number
): string[] {
  const rules = marketplaceById(marketplace);
  const gaps: string[] = [];
  const title = draft.title.trim();
  const description = draft.description.trim();
  if (!asset.photoUrl.trim()) gaps.push('Add a photo of the item.');
  if (!(price > 0)) gaps.push('Set a price above zero.');
  if (!title) gaps.push('Add a title.');
  else if (title.length > rules.titleMax) gaps.push(`Shorten the title to ${rules.titleMax} characters.`);
  if (description.length < 10) gaps.push('Write a description of at least a few words.');
  if (hasContact(description)) gaps.push('Take the phone number or email out of the description.');
  if (marketplace === 'ebay' || marketplace === 'facebook') {
    if (!draft.condition) gaps.push('Choose a condition.');
  }
  if (marketplace === 'ebay') {
    if (!asset.brand.trim()) gaps.push('Add a brand on the item.');
    if (!/^\d{4}$/.test(draft.postcode.trim())) gaps.push('Add a 4-digit postcode.');
  }
  if (marketplace === 'facebook' || marketplace === 'gumtree') {
    if (draft.place.trim().length < 2) gaps.push('Add the suburb or town.');
  }
  if (marketplace === 'depop' && SIZE_CATEGORIES.includes(asset.category) && !mentionsSize(asset, description)) {
    gaps.push('Add the size in the description.');
  }
  return gaps;
}

function hasContact(text: string): boolean {
  const digits = text.replace(/[^\d+]/g, '');
  return EMAIL.test(text) || PHONE.test(digits);
}

function mentionsSize(asset: Pick<Asset, 'specs'>, description: string): boolean {
  const inSpecs = Object.keys(asset.specs).some((key) => /size/i.test(key) && asset.specs[key].trim() !== '');
  return inSpecs || /\bsize\b/i.test(description);
}

/** The text handed to the share sheet. The owner still confirms the listing on the marketplace. */
export function listingMessage(draft: ListingDraft, priceLabel: string): string {
  const condition = LISTING_CONDITIONS.find((entry) => entry.value === draft.condition)?.label;
  return [draft.title.trim(), priceLabel, condition ? `Condition: ${condition}` : '', [draft.place.trim(), draft.postcode.trim()].filter(Boolean).join(' '), draft.description.trim()]
    .filter(Boolean)
    .join('\n');
}

const listingKey = (assetId: string) => `listing:${assetId}`;

function isCondition(value: unknown): value is ListingCondition {
  return value === '' || value === 'new' || value === 'used' || value === 'parts';
}

function parseDraft(raw: string | undefined): ListingDraft | null {
  try {
    const data: unknown = JSON.parse(raw ?? 'null');
    if (typeof data !== 'object' || data === null) return null;
    const draft = data as Partial<ListingDraft>;
    if (typeof draft.title !== 'string' || typeof draft.description !== 'string') return null;
    if (typeof draft.postcode !== 'string' || typeof draft.place !== 'string' || !isCondition(draft.condition)) return null;
    return { title: draft.title, description: draft.description, condition: draft.condition, postcode: draft.postcode, place: draft.place };
  } catch {
    return null;
  }
}

/** The saved listing, or a draft built from the item when nothing has been saved. */
export async function getListingDraft(
  db: SQLiteDatabase,
  assetId: string,
  asset: Pick<Asset, 'brand' | 'modelNumber' | 'name' | 'location' | 'serialNumber' | 'purchaseDate'>
): Promise<ListingDraft> {
  const row = await dbFirst<{ value: string }>(db, 'SELECT value FROM app_meta WHERE key = ?', [listingKey(assetId)]);
  return parseDraft(row?.value) ?? defaultListing(asset);
}

export async function saveListingDraft(db: SQLiteDatabase, assetId: string, draft: ListingDraft): Promise<void> {
  await dbRun(db, 'INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)', [listingKey(assetId), JSON.stringify(draft)]);
}
