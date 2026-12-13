/**
 * The text copied to each marketplace, built from the form the owner filled in.
 */

import type { ListingPlatform } from '@/types/asset';

import { suggestEbayTitle, suggestFacebookTitle, suggestGumtreeTitle } from './defaults';
import {
  EBAY_CONDITIONS,
  EBAY_POSTAGE,
  EBAY_RETURNS,
  EBAY_TITLE_MAX,
  type EbayDraft,
  FACEBOOK_CONDITIONS,
  FACEBOOK_FULFILLMENT,
  type FacebookDraft,
  GUMTREE_CONDITIONS,
  GUMTREE_HANDOVER,
  GUMTREE_PRICE_TYPES,
  type GumtreeDraft,
  type ListingCopy,
  type ListingForms,
  type ListingItem,
} from './platforms';
import { block, moneyLine, optionLabel, resolvedTitle } from './text';

export function facebookCopy(draft: FacebookDraft, item: ListingItem, currency: string): ListingCopy {
  const title = resolvedTitle(draft.titleTouched, draft.title, suggestFacebookTitle(draft, item));
  const description = draft.description.trim();
  const full = block(
    [
      title,
      moneyLine(draft.price, currency),
      optionLabel(FACEBOOK_CONDITIONS, draft.condition) ? `Condition: ${optionLabel(FACEBOOK_CONDITIONS, draft.condition)}` : '',
      optionLabel(FACEBOOK_FULFILLMENT, draft.fulfillment),
      [draft.suburb.trim(), draft.postcode.trim()].filter(Boolean).join(' '),
    ],
    description,
  );
  return { title, description, full };
}

export function ebayCopy(draft: EbayDraft, item: ListingItem, currency: string): ListingCopy {
  const title = resolvedTitle(draft.titleTouched, draft.title, suggestEbayTitle(draft, item)).slice(0, EBAY_TITLE_MAX);
  const description = draft.description.trim();
  const format = draft.format === 'auction' ? 'Auction' : 'Buy It Now';
  const priceLabel = draft.format === 'auction' ? 'Starting bid: ' : '';
  const full = block(
    [
      title,
      draft.bestOffer ? `${format} · Best Offer` : format,
      moneyLine(draft.price, currency, priceLabel),
      optionLabel(EBAY_CONDITIONS, draft.condition) ? `Condition: ${optionLabel(EBAY_CONDITIONS, draft.condition)}` : '',
      draft.brand.trim() ? `Brand: ${draft.brand.trim()}` : '',
      draft.model.trim() ? `Model: ${draft.model.trim()}` : '',
      draft.serial.trim() ? `Serial: ${draft.serial.trim()}` : '',
      optionLabel(EBAY_POSTAGE, draft.postage) ? `Postage: ${optionLabel(EBAY_POSTAGE, draft.postage)}` : '',
      draft.handling ? `Handling: ${draft.handling} business day${draft.handling === '1' ? '' : 's'}` : '',
      optionLabel(EBAY_RETURNS, draft.returns) ? `Returns: ${optionLabel(EBAY_RETURNS, draft.returns)}` : '',
    ],
    description,
  );
  return { title, description, full };
}

export function gumtreeCopy(draft: GumtreeDraft, item: ListingItem, currency: string): ListingCopy {
  const title = resolvedTitle(draft.titleTouched, draft.title, suggestGumtreeTitle(draft, item));
  const description = draft.description.trim();
  const priceType = optionLabel(GUMTREE_PRICE_TYPES, draft.priceType);
  const showAmount = draft.priceType === 'fixed' || draft.priceType === 'negotiable';
  const full = block(
    [
      title,
      priceType,
      showAmount ? moneyLine(draft.price, currency) : '',
      optionLabel(GUMTREE_CONDITIONS, draft.condition) ? `Condition: ${optionLabel(GUMTREE_CONDITIONS, draft.condition)}` : '',
      optionLabel(GUMTREE_HANDOVER, draft.handover),
      [draft.suburb.trim(), draft.postcode.trim()].filter(Boolean).join(' '),
    ],
    description,
  );
  return { title, description, full };
}

export function platformCopy(platform: ListingPlatform, forms: ListingForms, item: ListingItem, currency: string): ListingCopy {
  if (platform === 'facebook') return facebookCopy(forms.facebook, item, currency);
  if (platform === 'ebay') return ebayCopy(forms.ebay, item, currency);
  return gumtreeCopy(forms.gumtree, item, currency);
}
