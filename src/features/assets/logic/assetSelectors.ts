import { daysBetweenIso, todayIso } from '@/lib/dates';
import type { Asset } from '@/types/asset';

import type { CategoryChoice } from './categoryCounts';
import type { PortfolioStats } from '../types';
import { computeCategoryBreakdown } from './categoryBreakdown';
import { isAlertDue } from './dueStatus';
import { computeCollectionGrowth, computeProofCoverage, findNextWarrantyExpiry } from './portfolioInsights';

/** Owned items only. A sold record stays in the archive and out of the cost basis. */
export function ownedAssets(assets: readonly Asset[]): Asset[] {
  return assets.filter((asset) => asset.listingStatus !== 'sold');
}

/** Everything the portfolio header shows. `today` is injectable so the result is deterministic in tests. */
export function computePortfolioStats(assets: readonly Asset[], today: string = todayIso()): PortfolioStats {
  const owned = ownedAssets(assets);
  return {
    assetCount: owned.length,
    totalValue: owned.reduce((sum, asset) => sum + asset.purchasePrice, 0),
    alertCount: owned.filter(isAlertDue).length,
    breakdown: computeCategoryBreakdown(owned),
    growth: computeCollectionGrowth(owned),
    proofCoverage: computeProofCoverage(owned),
    nextExpiry: findNextWarrantyExpiry(owned, today),
  };
}

/** Filters by holding, then category, then a case-insensitive match on name, second name, brand, model, serial or location. */
export function filterAssets(assets: readonly Asset[], category: CategoryChoice, query: string): Asset[] {
  const needle = query.trim().toLowerCase();
  const holding = assets.filter((asset) => (category === 'sold' ? asset.listingStatus === 'sold' : asset.listingStatus !== 'sold'));

  return holding.filter((asset) => {
    if (category !== 'all' && category !== 'sold' && asset.category !== category) return false;
    if (needle === '') return true;
    return [asset.name, asset.secondName, asset.brand, asset.modelNumber, asset.serialNumber, asset.location].some((field) =>
      field?.toLowerCase().includes(needle)
    );
  });
}

/** Length of the warranty in days, never below 1 so the countdown ring can divide by it. */
export function warrantyTermDays(asset: Pick<Asset, 'purchaseDate' | 'warrantyEndDate'>): number {
  return Math.max(daysBetweenIso(asset.purchaseDate, asset.warrantyEndDate), 1);
}
