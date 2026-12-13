import { daysBetweenIso } from '@/lib/dates';
import type { Asset } from '@/types/asset';

import type { ProofCoverage, WarrantyExpiry } from '../types';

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
