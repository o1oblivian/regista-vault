import { roundMoney } from '@/lib/money';
import { ASSET_CATEGORIES, type Asset, type AssetCategory } from '@/types/asset';

import type { CategorySlice } from '../types';

const ALL_CATEGORIES: readonly AssetCategory[] = ASSET_CATEGORIES;

/**
 * Splits portfolio value by category, largest first. Categories with no value are left out.
 * Percentages are whole numbers that always add up to 100 (largest-remainder rounding).
 */
export function computeCategoryBreakdown(assets: readonly Asset[]): CategorySlice[] {
  const totals = new Map<AssetCategory, { value: number; count: number }>();
  for (const asset of assets) {
    const current = totals.get(asset.category) ?? { value: 0, count: 0 };
    totals.set(asset.category, { value: current.value + asset.purchasePrice, count: current.count + 1 });
  }

  const grand = roundMoney([...totals.values()].reduce((sum, entry) => sum + entry.value, 0));
  if (grand <= 0) return [];

  const slices = ALL_CATEGORIES.flatMap((category) => {
    const entry = totals.get(category);
    if (!entry || entry.value <= 0) return [];
    const { count } = entry;
    const value = roundMoney(entry.value);
    const exact = (value / grand) * 100;
    return [{ category, count, value, percent: Math.floor(exact), remainder: exact - Math.floor(exact) }];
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
    .map(({ category, count, value, percent }) => ({ category, count, value, percent }));
}
