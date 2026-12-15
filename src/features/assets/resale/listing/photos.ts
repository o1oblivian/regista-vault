/**
 * Which photos go on a listing: the choices offered, the default pick and the per-marketplace limit.
 */

import { samplePhotoKey } from '@/lib/samplePhotoUri';
import type { ListingPlatform } from '@/types/asset';

import { type ListingPhoto, PHOTO_LIMIT } from './platforms';

export function listingPhotoChoices(
  coverUri: string,
  extras: readonly { id: string; uri: string }[],
  receiptUri = '',
): ListingPhoto[] {
  const blocked = new Set([receiptUri.trim()].filter(Boolean));
  const photos: ListingPhoto[] = [];
  const push = (id: string, uri: string) => {
    const trimmed = uri.trim();
    // A sample item's pictures ship with the app and are not files that can be handed to a marketplace.
    if (!trimmed || blocked.has(trimmed) || samplePhotoKey(trimmed) !== null || /\/(receipts|documents)\//i.test(trimmed)) return;
    photos.push({ id, uri: trimmed });
  };
  push('cover', coverUri);
  for (const extra of extras) push(extra.id, extra.uri);
  return photos;
}

export function defaultPhotoSelection(photos: readonly ListingPhoto[], platform: ListingPlatform): string[] {
  return photos.slice(0, PHOTO_LIMIT[platform]).map((photo) => photo.id);
}

export function trimPhotoSelection(selected: readonly string[], photos: readonly ListingPhoto[], platform: ListingPlatform): string[] {
  const ids = new Set(photos.map((photo) => photo.id));
  return selected.filter((id) => ids.has(id)).slice(0, PHOTO_LIMIT[platform]);
}

export function togglePhotoSelection(
  selected: readonly string[],
  id: string,
  photos: readonly ListingPhoto[],
  platform: ListingPlatform,
): string[] {
  if (selected.includes(id)) return selected.filter((entry) => entry !== id);
  if (selected.length >= PHOTO_LIMIT[platform]) return [...selected];
  if (!photos.some((photo) => photo.id === id)) return [...selected];
  return [...selected, id];
}
