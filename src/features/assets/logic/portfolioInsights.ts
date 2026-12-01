import { daysBetweenIso } from '@/lib/dates';
import type { Asset } from '@/types/asset';

import type { GrowthPoint, ProofCoverage, WarrantyExpiry } from '../types';

/**
 * Running total of what was paid for the collection, one point per purchase date, oldest first.
 * Assets bought on the same day collapse into one point. This is cost basis, not market value: the app
 * has no price feed, so it never invents a valuation.
 */
export function computeCollectionGrowth(assets: readonly Asset[]): GrowthPoint[] {
  const byDate = new Map<string, number>();
  for (const asset of assets) {
    byDate.set(asset.purchaseDate, (byDate.get(asset.purchaseDate) ?? 0) + asset.purchasePrice);
  }

  let runningTotal = 0;
  return [...byDate.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([date, spent]) => {
      runningTotal += spent;
      return { date, total: runningTotal };
    });
}

/** How much of the collection is fully evidenced. An empty collection reports 0%, never NaN. */
export function computeProofCoverage(assets: readonly Asset[]): ProofCoverage {
  const verified = assets.filter((asset) => asset.status === 'verified').length;
  const total = assets.length;
  return { verified, total, percent: total === 0 ? 0 : Math.round((verified / total) * 100) };
}

/** The warranty that ends soonest, ignoring any that already ended. Null when none is still running. */
export function findNextWarrantyExpiry(assets: readonly Asset[], today: string): WarrantyExpiry | null {
  let next: WarrantyExpiry | null = null;
  for (const asset of assets) {
    const daysRemaining = daysBetweenIso(today, asset.warrantyEndDate);
    if (daysRemaining < 0) continue;
    if (next === null || daysRemaining < next.daysRemaining) {
      next = { assetName: asset.name, date: asset.warrantyEndDate, daysRemaining };
    }
  }
  return next;
}
