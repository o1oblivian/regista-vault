/**
 * What a listing still lacks before it can be posted, and warnings about contact details in the text.
 */

import type { ListingPlatform } from '@/types/asset';

import { platformCopy } from './copy';
import { EBAY_TITLE_MAX, type ListingForms, type ListingItem } from './platforms';
import { validAustralianPostcode } from './seller';

const EMAIL = /\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b/i;

const STREET =
  /\b\d{1,5}\s+(?:[A-Za-z][A-Za-z.'-]*)(?:\s+[A-Za-z][A-Za-z.'-]*){0,3}\s(?:street|st|road|rd|avenue|ave|drive|dr|lane|ln|court|ct|place|pl|crescent|cres|parade|pde|highway|hwy|terrace|tce|boulevard|blvd)\b/i;

function hasPhone(text: string): boolean {
  const compact = text.replace(/[().\-\s]/g, '');
  return /(?:\+?61|0)4\d{8}(?!\d)/.test(compact) || /(?:\+?61|0)[2378]\d{8}(?!\d)/.test(compact);
}

/** Email, Australian phone, or a street address. Prices and postcodes are left alone. */
export function contactWarning(text: string): string | null {
  const found: string[] = [];
  if (EMAIL.test(text)) found.push('an email');
  if (hasPhone(text)) found.push('a phone number');
  if (STREET.test(text)) found.push('a street address');
  if (found.length === 0) return null;
  return `Take ${found.join(' and ')} out of the title and description. Gumtree hides ads that include them.`;
}

function needsPrice(price: string): boolean {
  return !(Number(price.trim()) > 0);
}

function placeGaps(suburb: string, postcode: string): string[] {
  const gaps: string[] = [];
  if (suburb.trim().length < 2 || !validAustralianPostcode(postcode)) {
    gaps.push('Enter the suburb and postcode you sell from.');
  }
  return gaps;
}

export function platformGaps(platform: ListingPlatform, forms: ListingForms, item: ListingItem): string[] {
  const copy = platformCopy(platform, forms, item, 'AUD');
  const gaps: string[] = [];
  if (!copy.title) gaps.push('Add a title.');
  if (platform === 'ebay' && copy.title.length > EBAY_TITLE_MAX) gaps.push(`Shorten the title to ${EBAY_TITLE_MAX} characters.`);
  if (copy.description.trim().length < 10) gaps.push('Write a description of at least a few words.');

  if (platform === 'facebook') {
    const draft = forms.facebook;
    if (needsPrice(draft.price)) gaps.push('Set a price above zero.');
    if (!draft.condition) gaps.push('Choose a condition.');
    if (!draft.fulfillment) gaps.push('Choose pickup, drop-off, or shipping.');
    gaps.push(...placeGaps(draft.suburb, draft.postcode));
  } else if (platform === 'ebay') {
    const draft = forms.ebay;
    if (needsPrice(draft.price)) gaps.push(draft.format === 'auction' ? 'Set a starting bid above zero.' : 'Set a price above zero.');
    if (!draft.condition) gaps.push('Choose a condition.');
    if (!draft.postage) gaps.push('Choose postage or local pickup.');
    if (!draft.returns) gaps.push('Choose a return policy.');
  } else {
    const draft = forms.gumtree;
    const priced = draft.priceType === 'fixed' || draft.priceType === 'negotiable';
    if (priced && needsPrice(draft.price)) gaps.push('Set a price above zero.');
    if (!draft.condition) gaps.push('Choose a condition.');
    if (!draft.handover) gaps.push('Choose pickup, delivery, or both.');
    gaps.push(...placeGaps(draft.suburb, draft.postcode));
    const warning = contactWarning(`${copy.title}\n${copy.description}`);
    if (warning) gaps.push(warning);
  }
  return gaps;
}
