/**
 * Reads back a saved listing form. Anything from storage is checked field by field, so an old or damaged save falls back to the defaults.
 */

import type { ListingPlatform } from '@/types/asset';

import {
  EBAY_CONDITIONS,
  EBAY_POSTAGE,
  type EbayCondition,
  type EbayDraft,
  type EbayHandling,
  type EbayPostage,
  type EbayReturns,
  FACEBOOK_CONDITIONS,
  FACEBOOK_FULFILLMENT,
  type FacebookCondition,
  type FacebookDraft,
  type FacebookFulfillment,
  GUMTREE_HANDOVER,
  GUMTREE_PRICE_TYPES,
  type GumtreeCondition,
  type GumtreeDraft,
  type GumtreeHandover,
  type GumtreePriceType,
  type ListingForms,
  type SellerLocation,
} from './platforms';

function isFacebookCondition(value: unknown): value is FacebookCondition {
  return value === '' || FACEBOOK_CONDITIONS.some((option) => option.value === value);
}

function isFacebookFulfillment(value: unknown): value is FacebookFulfillment {
  return value === '' || FACEBOOK_FULFILLMENT.some((option) => option.value === value);
}

function isEbayCondition(value: unknown): value is EbayCondition {
  return value === '' || EBAY_CONDITIONS.some((option) => option.value === value);
}

function isEbayPostage(value: unknown): value is EbayPostage {
  return value === '' || EBAY_POSTAGE.some((option) => option.value === value);
}

function isEbayHandling(value: unknown): value is EbayHandling {
  return value === '1' || value === '2' || value === '3';
}

function isEbayReturns(value: unknown): value is EbayReturns {
  return value === '' || value === 'none' || value === '30';
}

function isGumtreePrice(value: unknown): value is GumtreePriceType {
  return GUMTREE_PRICE_TYPES.some((option) => option.value === value);
}

function isGumtreeCondition(value: unknown): value is GumtreeCondition {
  return value === '' || value === 'new' || value === 'used';
}

function isGumtreeHandover(value: unknown): value is GumtreeHandover {
  return value === '' || GUMTREE_HANDOVER.some((option) => option.value === value);
}

function readString(value: unknown, fallback: string): string {
  return typeof value === 'string' ? value : fallback;
}

export function parseSellerLocation(raw: string | undefined): SellerLocation | null {
  try {
    const data: unknown = JSON.parse(raw ?? 'null');
    if (typeof data !== 'object' || data === null) return null;
    const record = data as Partial<SellerLocation>;
    if (typeof record.suburb !== 'string' || typeof record.postcode !== 'string') return null;
    return { suburb: record.suburb, postcode: record.postcode };
  } catch {
    return null;
  }
}

export function mergeListingForms(raw: string | undefined, fallback: ListingForms): ListingForms {
  try {
    const data: unknown = JSON.parse(raw ?? 'null');
    if (typeof data !== 'object' || data === null) return fallback;
    const saved = data as Partial<Record<ListingPlatform, unknown>>;
    return {
      facebook: mergeFacebook(saved.facebook, fallback.facebook),
      ebay: mergeEbay(saved.ebay, fallback.ebay),
      gumtree: mergeGumtree(saved.gumtree, fallback.gumtree),
    };
  } catch {
    return fallback;
  }
}

function mergeFacebook(value: unknown, fallback: FacebookDraft): FacebookDraft {
  if (typeof value !== 'object' || value === null) return fallback;
  const draft = value as Partial<FacebookDraft>;
  return {
    title: readString(draft.title, fallback.title),
    titleTouched: draft.titleTouched === true,
    price: readString(draft.price, fallback.price),
    condition: isFacebookCondition(draft.condition) ? draft.condition : fallback.condition,
    fulfillment: isFacebookFulfillment(draft.fulfillment) ? draft.fulfillment : fallback.fulfillment,
    suburb: readString(draft.suburb, fallback.suburb),
    postcode: readString(draft.postcode, fallback.postcode),
    description: readString(draft.description, fallback.description),
  };
}

function mergeEbay(value: unknown, fallback: EbayDraft): EbayDraft {
  if (typeof value !== 'object' || value === null) return fallback;
  const draft = value as Partial<EbayDraft>;
  return {
    title: readString(draft.title, fallback.title),
    titleTouched: draft.titleTouched === true,
    format: draft.format === 'auction' ? 'auction' : 'bin',
    bestOffer: draft.bestOffer === true,
    price: readString(draft.price, fallback.price),
    condition: isEbayCondition(draft.condition) ? draft.condition : fallback.condition,
    brand: readString(draft.brand, fallback.brand),
    model: readString(draft.model, fallback.model),
    serial: readString(draft.serial, fallback.serial),
    postage: isEbayPostage(draft.postage) ? draft.postage : fallback.postage,
    handling: isEbayHandling(draft.handling) ? draft.handling : fallback.handling,
    returns: isEbayReturns(draft.returns) ? draft.returns : fallback.returns,
    description: readString(draft.description, fallback.description),
  };
}

function mergeGumtree(value: unknown, fallback: GumtreeDraft): GumtreeDraft {
  if (typeof value !== 'object' || value === null) return fallback;
  const draft = value as Partial<GumtreeDraft>;
  return {
    title: readString(draft.title, fallback.title),
    titleTouched: draft.titleTouched === true,
    priceType: isGumtreePrice(draft.priceType) ? draft.priceType : fallback.priceType,
    price: readString(draft.price, fallback.price),
    condition: isGumtreeCondition(draft.condition) ? draft.condition : fallback.condition,
    handover: isGumtreeHandover(draft.handover) ? draft.handover : fallback.handover,
    suburb: readString(draft.suburb, fallback.suburb),
    postcode: readString(draft.postcode, fallback.postcode),
    description: readString(draft.description, fallback.description),
  };
}
