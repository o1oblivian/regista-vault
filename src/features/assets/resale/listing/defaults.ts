/**
 * The starting form for each marketplace, filled from the item before the owner changes anything.
 */

import {
  EBAY_TITLE_MAX,
  type EbayCondition,
  type EbayDraft,
  type FacebookCondition,
  type FacebookDraft,
  type GumtreeDraft,
  type ListingForms,
  type ListingItem,
  type SellerLocation,
} from './platforms';
import { bulletDescription, listingHeadline, plainDescription } from './text';

const FACEBOOK_TITLE_CONDITION: Record<Exclude<FacebookCondition, ''>, string> = {
  new: 'New',
  'like-new': 'Like New',
  good: 'Used - Good',
  fair: 'Used - Fair',
};

const EBAY_TITLE_CONDITION: Record<Exclude<EbayCondition, ''>, string> = {
  'brand-new': 'Brand New',
  opened: 'Opened never used',
  used: 'Used',
  parts: 'For parts',
};

export function suggestFacebookTitle(draft: Pick<FacebookDraft, 'condition' | 'fulfillment' | 'suburb'>, item: ListingItem): string {
  const condition = draft.condition ? FACEBOOK_TITLE_CONDITION[draft.condition] : '';
  const head = [condition, listingHeadline(item)].filter(Boolean).join(' ');
  const suburb = draft.suburb.trim();
  if (!suburb) return head;
  return draft.fulfillment === 'pickup' ? `${head} - ${suburb} Pickup` : `${head} - ${suburb}`;
}

export function suggestEbayTitle(draft: Pick<EbayDraft, 'condition'>, item: ListingItem): string {
  const condition = draft.condition ? EBAY_TITLE_CONDITION[draft.condition] : '';
  return [item.brand.trim(), item.modelNumber.trim() || item.name.trim(), condition].filter(Boolean).join(' ').slice(0, EBAY_TITLE_MAX).trim();
}

export function suggestGumtreeTitle(draft: Pick<GumtreeDraft, 'condition'>, item: ListingItem): string {
  const condition = draft.condition === 'new' ? 'New' : draft.condition === 'used' ? 'Used' : '';
  return [condition, listingHeadline(item)].filter(Boolean).join(' ');
}

export function facebookDefaults(item: ListingItem, price: string, seller: SellerLocation): FacebookDraft {
  const draft: FacebookDraft = {
    title: '',
    titleTouched: false,
    price,
    condition: '',
    fulfillment: 'pickup',
    suburb: seller.suburb.trim(),
    postcode: seller.postcode.trim(),
    description: bulletDescription(item),
  };
  return { ...draft, title: suggestFacebookTitle(draft, item) };
}

export function ebayDefaults(item: ListingItem, price: string): EbayDraft {
  const draft: EbayDraft = {
    title: '',
    titleTouched: false,
    format: 'bin',
    bestOffer: false,
    price,
    condition: '',
    brand: item.brand.trim(),
    model: item.modelNumber.trim(),
    serial: item.serialNumber?.trim() ?? '',
    postage: 'standard',
    handling: '2',
    returns: '30',
    description: plainDescription(item),
  };
  return { ...draft, title: suggestEbayTitle(draft, item) };
}

export function gumtreeDefaults(item: ListingItem, price: string, seller: SellerLocation): GumtreeDraft {
  const draft: GumtreeDraft = {
    title: '',
    titleTouched: false,
    priceType: 'fixed',
    price,
    condition: '',
    handover: 'pickup',
    suburb: seller.suburb.trim(),
    postcode: seller.postcode.trim(),
    description: plainDescription(item),
  };
  return { ...draft, title: suggestGumtreeTitle(draft, item) };
}

export function defaultForms(item: ListingItem, price: string, seller: SellerLocation): ListingForms {
  return {
    facebook: facebookDefaults(item, price, seller),
    ebay: ebayDefaults(item, price),
    gumtree: gumtreeDefaults(item, price, seller),
  };
}
