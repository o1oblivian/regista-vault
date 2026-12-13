import { type ListingForms, type ListingItem } from '@/features/assets/resale/listing/platforms';
import type { Asset, ListingPlatform } from '@/types/asset';

export function listingItem(asset: Asset): ListingItem {
  return {
    brand: asset.brand,
    name: asset.name,
    secondName: asset.secondName,
    modelNumber: asset.modelNumber,
    serialNumber: asset.serialNumber,
    purchaseDate: asset.purchaseDate,
  };
}

export function askingPrice(platform: ListingPlatform, forms: ListingForms): number {
  if (platform === 'gumtree' && (forms.gumtree.priceType === 'free' || forms.gumtree.priceType === 'swap')) return 0;
  const raw = platform === 'facebook' ? forms.facebook.price : platform === 'ebay' ? forms.ebay.price : forms.gumtree.price;
  const value = Number(raw);
  return Number.isFinite(value) && value > 0 ? value : 0;
}

export function placeOf(platform: ListingPlatform, forms: ListingForms): { suburb: string; postcode: string } {
  if (platform === 'ebay') return { suburb: '', postcode: '' };
  const draft = platform === 'facebook' ? forms.facebook : forms.gumtree;
  return { suburb: draft.suburb, postcode: draft.postcode };
}

export function fillPlace<T extends { suburb: string; postcode: string }>(draft: T, place: { suburb: string; postcode: string }): T {
  if (draft.suburb.trim() || draft.postcode.trim()) return draft;
  return { ...draft, suburb: place.suburb, postcode: place.postcode };
}
