/** Australian listing handoff. Regista prepares the copy. The marketplace still has to accept it. */

import type { ListingPlatform } from '@/types/asset';

export const PLATFORM_ORDER = ['facebook', 'ebay', 'gumtree'] as const;

export const PLATFORM_LABEL: Record<ListingPlatform, string> = {
  facebook: 'Facebook',
  ebay: 'eBay AU',
  gumtree: 'Gumtree',
};

export const PLATFORM_URL: Record<ListingPlatform, string> = {
  facebook: 'https://www.facebook.com/marketplace/create/',
  ebay: 'https://www.ebay.com.au/sl/sell',
  gumtree: 'https://www.gumtree.com.au/p-post-ad.html',
};

export const PHOTO_LIMIT: Record<ListingPlatform, number> = {
  facebook: 10,
  ebay: 24,
  gumtree: 10,
};

export const EBAY_TITLE_MAX = 80;

export interface SellerLocation {
  suburb: string;
  postcode: string;
}

export interface ListingItem {
  brand: string;
  name: string;
  secondName?: string;
  modelNumber: string;
  serialNumber?: string;
  purchaseDate: string;
}

export interface ListingPhoto {
  id: string;
  uri: string;
}

export const FACEBOOK_CONDITIONS = [
  { value: 'new', label: 'New' },
  { value: 'like-new', label: 'Used - Like New' },
  { value: 'good', label: 'Used - Good' },
  { value: 'fair', label: 'Used - Fair' },
] as const;

export const FACEBOOK_FULFILLMENT = [
  { value: 'pickup', label: 'Local Pickup' },
  { value: 'dropoff', label: 'Drop-off' },
  { value: 'shipping', label: 'Shipping' },
] as const;

export const EBAY_FORMATS = [
  { value: 'bin', label: 'Buy It Now' },
  { value: 'auction', label: 'Auction' },
] as const;

export const EBAY_CONDITIONS = [
  { value: 'brand-new', label: 'Brand New' },
  { value: 'opened', label: 'Opened - never used' },
  { value: 'used', label: 'Used' },
  { value: 'parts', label: 'For parts' },
] as const;

export const EBAY_POSTAGE = [
  { value: 'standard', label: 'AusPost Standard' },
  { value: 'express', label: 'AusPost Express' },
  { value: 'free', label: 'Free Postage' },
  { value: 'pickup', label: 'Local Pickup Only' },
] as const;

export const EBAY_HANDLING = [
  { value: '1', label: '1 day' },
  { value: '2', label: '2 days' },
  { value: '3', label: '3 days' },
] as const;

export const EBAY_RETURNS = [
  { value: 'none', label: 'No returns' },
  { value: '30', label: '30-day returns' },
] as const;

export const GUMTREE_PRICE_TYPES = [
  { value: 'fixed', label: 'Fixed Price' },
  { value: 'negotiable', label: 'Negotiable' },
  { value: 'free', label: 'Free' },
  { value: 'swap', label: 'Swap/Trade' },
] as const;

export const GUMTREE_CONDITIONS = [
  { value: 'new', label: 'New' },
  { value: 'used', label: 'Used' },
] as const;

export const GUMTREE_HANDOVER = [
  { value: 'pickup', label: 'Pickup only' },
  { value: 'delivery', label: 'Delivery' },
  { value: 'both', label: 'Pickup and delivery' },
] as const;

export type FacebookCondition = (typeof FACEBOOK_CONDITIONS)[number]['value'] | '';
export type FacebookFulfillment = (typeof FACEBOOK_FULFILLMENT)[number]['value'] | '';
type EbayFormat = (typeof EBAY_FORMATS)[number]['value'];
export type EbayCondition = (typeof EBAY_CONDITIONS)[number]['value'] | '';
export type EbayPostage = (typeof EBAY_POSTAGE)[number]['value'] | '';
export type EbayHandling = (typeof EBAY_HANDLING)[number]['value'];
export type EbayReturns = (typeof EBAY_RETURNS)[number]['value'] | '';
export type GumtreePriceType = (typeof GUMTREE_PRICE_TYPES)[number]['value'];
export type GumtreeCondition = (typeof GUMTREE_CONDITIONS)[number]['value'] | '';
export type GumtreeHandover = (typeof GUMTREE_HANDOVER)[number]['value'] | '';

export interface FacebookDraft {
  title: string;
  titleTouched: boolean;
  price: string;
  condition: FacebookCondition;
  fulfillment: FacebookFulfillment;
  suburb: string;
  postcode: string;
  description: string;
}

export interface EbayDraft {
  title: string;
  titleTouched: boolean;
  format: EbayFormat;
  bestOffer: boolean;
  price: string;
  condition: EbayCondition;
  brand: string;
  model: string;
  serial: string;
  postage: EbayPostage;
  handling: EbayHandling;
  returns: EbayReturns;
  description: string;
}

export interface GumtreeDraft {
  title: string;
  titleTouched: boolean;
  priceType: GumtreePriceType;
  price: string;
  condition: GumtreeCondition;
  handover: GumtreeHandover;
  suburb: string;
  postcode: string;
  description: string;
}

export interface ListingForms {
  facebook: FacebookDraft;
  ebay: EbayDraft;
  gumtree: GumtreeDraft;
}

export interface ListingCopy {
  title: string;
  description: string;
  full: string;
}
