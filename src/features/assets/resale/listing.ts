import type { SQLiteDatabase } from 'expo-sqlite';

import { dbFirst, dbRun } from '@/db/query';
import { BUSINESS_CATEGORY_IDS, type Asset, type AssetCategory } from '@/types/asset';

import {
  defaultForms,
  emptySeller,
  mergeListingForms,
  parseSellerLocation,
  type ListingForms,
  type ListingItem,
  type SellerLocation,
} from './listingPlatform';
import { resaleQuery } from './resale';

/** A handoff. Regista does not publish the listing. */
export type MarketplaceId = 'ebay' | 'facebook' | 'gumtree' | 'grays' | 'craigslist' | 'mercari';

export interface Marketplace {
  id: MarketplaceId;
  name: string;
  createUrl: string;
  titleMax: number;
  needsCondition: boolean;
  needsBrand: boolean;
  needsPlace: boolean;
  postcode?: { label: string; test: (value: string) => boolean };
}

/** The country the list follows. Australia is the default. Currency is the country the owner chose in Settings. */
export type ListingRegion = 'AU' | 'US' | 'GB' | 'OTHER';

const FACEBOOK: Marketplace = {
  id: 'facebook',
  name: 'Facebook Marketplace',
  createUrl: 'https://www.facebook.com/marketplace/create/',
  titleMax: 100,
  needsCondition: true,
  needsBrand: false,
  needsPlace: true,
};

/** Workshop plant and the business deck: the gear Grays actually auctions. */
const GRAYS_CATEGORIES: readonly AssetCategory[] = ['machinery', ...BUSINESS_CATEGORY_IDS];

const POSTCODE = {
  AU: { label: 'Add a 4-digit postcode.', test: (value: string) => /^\d{4}$/.test(value.trim()) },
  US: { label: 'Add a 5-digit ZIP code.', test: (value: string) => /^\d{5}$/.test(value.trim()) },
  GB: { label: 'Add a postcode.', test: (value: string) => /^[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$/i.test(value.trim()) },
  OTHER: { label: 'Add a postcode.', test: (value: string) => value.trim().length >= 3 },
} as const;

function ebay(region: ListingRegion): Marketplace {
  const site = {
    AU: { name: 'eBay Australia', createUrl: 'https://www.ebay.com.au/sl/sell', postcode: POSTCODE.AU },
    US: { name: 'eBay', createUrl: 'https://www.ebay.com/sl/sell', postcode: POSTCODE.US },
    GB: { name: 'eBay UK', createUrl: 'https://www.ebay.co.uk/sl/sell', postcode: POSTCODE.GB },
    OTHER: { name: 'eBay', createUrl: 'https://www.ebay.com/sl/sell', postcode: POSTCODE.OTHER },
  }[region];
  return {
    id: 'ebay',
    name: site.name,
    createUrl: site.createUrl,
    titleMax: 80,
    needsCondition: true,
    needsBrand: true,
    needsPlace: false,
    postcode: site.postcode,
  };
}

function gumtree(region: 'AU' | 'GB'): Marketplace {
  return {
    id: 'gumtree',
    name: 'Gumtree',
    createUrl: region === 'AU' ? 'https://www.gumtree.com.au/postad' : 'https://www.gumtree.com/postad',
    titleMax: 50,
    needsCondition: false,
    needsBrand: false,
    needsPlace: true,
  };
}

const GRAYS: Marketplace = {
  id: 'grays',
  name: 'Grays',
  createUrl: 'https://www.grays.com/',
  titleMax: 80,
  needsCondition: true,
  needsBrand: true,
  needsPlace: false,
};

const CRAIGSLIST: Marketplace = {
  id: 'craigslist',
  name: 'Craigslist',
  createUrl: 'https://www.craigslist.org/',
  titleMax: 70,
  needsCondition: false,
  needsBrand: false,
  needsPlace: true,
};

const MERCARI: Marketplace = {
  id: 'mercari',
  name: 'Mercari',
  createUrl: 'https://www.mercari.com/sell/',
  titleMax: 80,
  needsCondition: true,
  needsBrand: false,
  needsPlace: false,
};

/** Australia when no currency has been chosen yet. USD, GBP, and AUD select a country. Anything else gets the short list. */
export function listingRegion(currency: string | undefined): ListingRegion {
  if (currency === 'USD') return 'US';
  if (currency === 'GBP') return 'GB';
  if (currency === 'AUD' || currency === undefined || currency === '') return 'AU';
  return 'OTHER';
}

export function regionLabel(region: ListingRegion): string {
  if (region === 'AU') return 'Australia';
  if (region === 'US') return 'the United States';
  if (region === 'GB') return 'the United Kingdom';
  return 'your country';
}

/** The sites offered for this country. Grays is only added for commercial, industrial, and vehicle gear. */
export function marketplacesFor(region: ListingRegion, category: AssetCategory): readonly Marketplace[] {
  if (region === 'US') return [FACEBOOK, ebay('US'), CRAIGSLIST, MERCARI];
  if (region === 'GB') return [ebay('GB'), FACEBOOK, gumtree('GB')];
  if (region === 'OTHER') return [FACEBOOK, ebay('OTHER')];
  const australia: Marketplace[] = [FACEBOOK, ebay('AU'), gumtree('AU')];
  if (GRAYS_CATEGORIES.includes(category)) australia.push(GRAYS);
  return australia;
}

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
  /** Postcode or ZIP. The format depends on the country of the marketplace. */
  postcode: string;
  /** Suburb, town, or city. Local marketplaces ask where the item is. */
  place: string;
}

const EMAIL = /\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b/i;
const PHONE = /\b(?:\+61|0)(?:4\d{8}|[2378]\d{8})\b/;

/** A starting listing from the item. Condition and postcode stay empty until the owner sets them. */
export function defaultListing(asset: Pick<Asset, 'brand' | 'modelNumber' | 'name' | 'secondName' | 'location' | 'serialNumber' | 'purchaseDate'>): ListingDraft {
  const year = /^\d{4}/.test(asset.purchaseDate) ? asset.purchaseDate.slice(0, 4) : '';
  const description = [
    asset.name.trim(),
    asset.secondName?.trim(),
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
    // A room such as Kitchen is where the item is kept, not the suburb a marketplace asks for.
    place: '',
  };
}

/**
 * What still fails that marketplace's listing rules. An empty list means the prepared listing can be shared.
 * Sharing still does not publish it; the marketplace can reject it.
 */
export function listingGaps(
  marketplace: Marketplace,
  asset: Pick<Asset, 'photoUrl' | 'brand'>,
  draft: ListingDraft,
  price: number
): string[] {
  const gaps: string[] = [];
  const title = draft.title.trim();
  const description = draft.description.trim();
  if (!asset.photoUrl.trim()) gaps.push('Add a photo of the item.');
  if (!(price > 0)) gaps.push('Set a price above zero.');
  if (!title) gaps.push('Add a title.');
  else if (title.length > marketplace.titleMax) gaps.push(`Shorten the title to ${marketplace.titleMax} characters.`);
  if (description.length < 10) gaps.push('Write a description of at least a few words.');
  if (hasContact(description)) gaps.push('Take the phone number or email out of the description.');
  if (marketplace.needsCondition && !draft.condition) gaps.push('Choose a condition.');
  if (marketplace.needsBrand && !asset.brand.trim()) gaps.push('Add a brand on the item.');
  if (marketplace.postcode && !marketplace.postcode.test(draft.postcode)) gaps.push(marketplace.postcode.label);
  if (marketplace.needsPlace && draft.place.trim().length < 2) gaps.push('Add the suburb or town.');
  return gaps;
}

function hasContact(text: string): boolean {
  const digits = text.replace(/[^\d+]/g, '');
  return EMAIL.test(text) || PHONE.test(digits);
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
