import { ASSET_CATEGORIES, type Asset, type AssetCategory } from '@/types/asset';

/** What the Assets screen is filtered to: everything, or one of the sixteen categories. */
export type CategoryChoice = 'all' | AssetCategory;

/** How many registered items sit in each category. Every category is present, so empty ones read as 0. */
export function countByCategory(assets: readonly Pick<Asset, 'category'>[]): Record<AssetCategory, number> {
  const counts = Object.fromEntries(ASSET_CATEGORIES.map((id) => [id, 0])) as Record<AssetCategory, number>;
  for (const asset of assets) counts[asset.category] += 1;
  return counts;
}
