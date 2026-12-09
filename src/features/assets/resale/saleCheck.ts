import type { ListingPlatform, ListingStatus } from '@/types/asset';

/** Days after a listing is handed off that Regista asks whether it has sold. */
export const LISTING_CHECK_DAYS = [3, 7, 14] as const;

const DAY_MS = 24 * 60 * 60 * 1000;

export const LISTING_PLATFORM_NAME: Record<ListingPlatform, string> = {
  facebook: 'Facebook Marketplace',
  ebay: 'eBay Australia',
  gumtree: 'Gumtree Australia',
};

export interface SaleDelta {
  direction: 'up' | 'down' | 'even';
  /** Absolute difference, in whole currency units. */
  difference: number;
}

/**
 * The next check-in after `after`. The first three land 3, 7 and 14 days from the listing.
 * Later ones repeat every 14 days, so "Not yet" always has a later date and the item itself stays listed.
 */
export function nextListingCheckAt(listedAt: number, after: number): number {
  for (const days of LISTING_CHECK_DAYS) {
    const at = listedAt + days * DAY_MS;
    if (at > after) return at;
  }
  const fortnight = LISTING_CHECK_DAYS[LISTING_CHECK_DAYS.length - 1] * DAY_MS;
  const firstRepeat = listedAt + fortnight;
  const steps = Math.floor((after - firstRepeat) / fortnight) + 1;
  return firstRepeat + steps * fortnight;
}

export function isListingCheckDue(
  asset: { listingStatus?: ListingStatus; listingCheckAt?: number },
  now: number,
): boolean {
  return asset.listingStatus === 'listed' && asset.listingCheckAt !== undefined && asset.listingCheckAt <= now;
}

/** How the sale price sits against what was paid. */
export function saleDelta(paid: number, sold: number): SaleDelta {
  const difference = Math.round((sold - paid) * 100) / 100;
  if (difference > 0) return { direction: 'up', difference };
  if (difference < 0) return { direction: 'down', difference: Math.abs(difference) };
  return { direction: 'even', difference: 0 };
}

/** A sale amount. Zero is allowed, for a gift or a free handover. Blank and junk are not. */
export function parseSalePrice(text: string): number | null {
  const cleaned = text.replace(/[$,\s]/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const value = Number(cleaned);
  return Number.isFinite(value) ? value : null;
}
