/**
 * Where the seller is: an empty location, the suburb line a listing shows, and the postcode check.
 */

import { type SellerLocation } from './platforms';

export function emptySeller(): SellerLocation {
  return { suburb: '', postcode: '' };
}

/**
 * Suburb and postcode come only from the saved selling location.
 * The item's storage place (Kitchen, Wardrobe, Garage) is never a suburb.
 */
export function sellingLocation(saved: SellerLocation | null, itemLocation: string): SellerLocation & { prompt: boolean } {
  // itemLocation is where the item is kept (Kitchen, Wardrobe). It is never the selling suburb.
  void itemLocation;
  const suburb = saved?.suburb.trim() ?? '';
  const postcode = saved?.postcode.trim() ?? '';
  return { suburb, postcode, prompt: suburb.length < 2 || !/^\d{4}$/.test(postcode) };
}

export function validAustralianPostcode(value: string): boolean {
  return /^\d{4}$/.test(value.trim());
}
