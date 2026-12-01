import { daysBetweenIso, todayIso } from '@/lib/dates';
import type { Asset } from '@/types/asset';

import type { CategoryFilterId, PortfolioStats } from '../types';
import { computeCategoryBreakdown } from './categoryBreakdown';
import { isAlertDue } from './dueStatus';
import { computeCollectionGrowth, computeProofCoverage, findNextWarrantyExpiry } from './portfolioInsights';

/** Everything the portfolio header shows. `today` is injectable so the result is deterministic in tests. */
export function computePortfolioStats(assets: readonly Asset[], today: string = todayIso()): PortfolioStats {
  return {
    assetCount: assets.length,
    totalValue: assets.reduce((sum, asset) => sum + asset.purchasePrice, 0),
    alertCount: assets.filter(isAlertDue).length,
    breakdown: computeCategoryBreakdown(assets),
    growth: computeCollectionGrowth(assets),
    proofCoverage: computeProofCoverage(assets),
    nextExpiry: findNextWarrantyExpiry(assets, today),
  };
}

/** Filters by category, then by a case-insensitive match on name, brand, model, serial or location. */
export function filterAssets(assets: readonly Asset[], category: CategoryFilterId, query: string): Asset[] {
  const needle = query.trim().toLowerCase();

  return assets.filter((asset) => {
    if (category !== 'all' && asset.category !== category) return false;
    if (needle === '') return true;
    return [asset.name, asset.brand, asset.modelNumber, asset.serialNumber, asset.location].some((field) =>
      field?.toLowerCase().includes(needle)
    );
  });
}

/** Length of the warranty in days, never below 1 so the countdown ring can divide by it. */
export function warrantyTermDays(asset: Pick<Asset, 'purchaseDate' | 'warrantyEndDate'>): number {
  return Math.max(daysBetweenIso(asset.purchaseDate, asset.warrantyEndDate), 1);
}
