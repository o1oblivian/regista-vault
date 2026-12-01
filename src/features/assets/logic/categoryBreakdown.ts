import { ASSET_CATEGORIES, type Asset, type AssetCategory } from '@/types/asset';

import type { CategorySlice } from '../types';

const ALL_CATEGORIES: readonly AssetCategory[] = ASSET_CATEGORIES;

/**
 * Splits portfolio value by category, largest first. Categories with no value are left out.
 * Percentages are whole numbers that always add up to 100 (largest-remainder rounding).
 */
export function computeCategoryBreakdown(assets: readonly Asset[]): CategorySlice[] {
  const totals = new Map<AssetCategory, number>();
  for (const asset of assets) {
    totals.set(asset.category, (totals.get(asset.category) ?? 0) + asset.purchasePrice);
  }

  const grand = [...totals.values()].reduce((sum, value) => sum + value, 0);
  if (grand <= 0) return [];

  const slices = ALL_CATEGORIES.flatMap((category) => {
    const value = totals.get(category) ?? 0;
    if (value <= 0) return [];
    const exact = (value / grand) * 100;
    return [{ category, value, percent: Math.floor(exact), remainder: exact - Math.floor(exact) }];
  });

  let leftover = 100 - slices.reduce((sum, slice) => sum + slice.percent, 0);
  const byRemainder = [...slices].sort((a, b) => b.remainder - a.remainder);
  for (const slice of byRemainder) {
    if (leftover <= 0) break;
    slice.percent += 1;
    leftover -= 1;
  }

  return slices
    .sort((a, b) => b.value - a.value)
    .map(({ category, value, percent }) => ({ category, value, percent }));
}
