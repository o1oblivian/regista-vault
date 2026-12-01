import { ASSET_CATEGORIES, type AssetCategory } from '@/types/asset';

import { findType } from '../registry/registry';

/**
 * Categories used by earlier versions, and where each one lands when nothing else is known about the item.
 * (The original `bags` is still a category, so it needs no entry.)
 */
export const LEGACY_CATEGORY_MAP: Readonly<Record<string, AssetCategory>> = {
  electronics: 'tech',
  tools: 'machinery',
  audiovisual: 'audio',
  luxury: 'bags',
  office: 'tech',
  fleet: 'machinery',
};

/** Registered types that decide the category instead of the old broad bucket. Mirrors migration v12. */
const TYPE_OVERRIDES: Readonly<Record<string, AssetCategory>> = {
  tv: 'tech',
  monitor: 'tech',
  projector: 'tech',
  console: 'gaming',
  camera: 'cameras',
  jewellery: 'jewellery',
  art: 'jewellery',
  bike: 'mobility',
};

/** A business item (registered as a `biz-` type) belongs in the business deck, as migration v13 files it. */
function businessOverride(itemType: unknown): AssetCategory | undefined {
  if (typeof itemType !== 'string' || !itemType.startsWith('biz-')) return undefined;
  return findType(itemType)?.category;
}

/**
 * A category id from older data (a backup, an import) as one of today's categories, or null when it is
 * not recognised. Current ids pass through unchanged. When the item's registered type is known it refines the
 * answer for the categories that were split (a TV was audiovisual and is now tech; a bike was fleet and is now
 * mobility), exactly as migration v12 does for the database.
 */
export function normalizeCategory(value: unknown, itemType?: unknown): AssetCategory | null {
  if (typeof value !== 'string') return null;
  const id = value.trim().toLowerCase();
  const current = ASSET_CATEGORIES.find((category) => category === id);
  if (current) return businessOverride(itemType) ?? current;

  const legacy = LEGACY_CATEGORY_MAP[id];
  if (!legacy) return null;
  const business = businessOverride(itemType);
  if (business && legacy) return business;
  const type = typeof itemType === 'string' ? TYPE_OVERRIDES[itemType] : undefined;
  return ['audiovisual', 'luxury', 'fleet'].includes(id) && type ? type : legacy;
}