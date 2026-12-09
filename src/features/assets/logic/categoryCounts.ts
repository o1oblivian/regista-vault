import { ASSET_CATEGORIES, type Asset, type AssetCategory } from '@/types/asset';

/** What the Assets screen is filtered to: everything owned, one category, or the sold archive. */
export type CategoryChoice = 'all' | 'sold' | AssetCategory;

/** How many owned items sit in each category. Sold items stay in the Sold archive, so they are not counted here. */
export function countByCategory(assets: readonly Pick<Asset, 'category' | 'listingStatus'>[]): Record<AssetCategory, number> {
  const counts = Object.fromEntries(ASSET_CATEGORIES.map((id) => [id, 0])) as Record<AssetCategory, number>;
  for (const asset of assets) {
    if (asset.listingStatus === 'sold') continue;
    counts[asset.category] += 1;
  }
  return counts;
}
