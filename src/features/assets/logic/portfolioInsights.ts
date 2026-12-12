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

/** What was paid in each purchase year, oldest year first. Taken from the running total, not a second pass. */
export function spendByYear(points: readonly GrowthPoint[]): { year: string; total: number }[] {
  const years: { year: string; total: number }[] = [];
  let carried = 0;
  let year = '';
  let end = 0;
  for (const point of points) {
    const next = point.date.slice(0, 4);
    if (!/^\d{4}$/.test(next)) continue;
    if (next !== year) {
      if (year) years.push({ year, total: Math.round((end - carried) * 100) / 100 });
      carried = end;
      year = next;
    }
    end = point.total;
  }
  if (year) years.push({ year, total: Math.round((end - carried) * 100) / 100 });
  return years.filter((entry) => entry.total > 0);
}

/**
 * True when the purchase dates can draw a line, not a single step.
 * A point has to sit in the middle of the span. Dates piled at one end stay off the chart.
 */
export function growthDrawsALine(points: readonly GrowthPoint[]): boolean {
  if (points.length < 3) return false;
  const first = points[0].date;
  const last = points[points.length - 1].date;
  const span = daysBetweenIso(first, last);
  if (span < 1) return false;
  return points.some((point, index) => {
    if (index === 0 || index === points.length - 1) return false;
    const along = daysBetweenIso(first, point.date) / span;
    return along >= 0.2 && along <= 0.8;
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
