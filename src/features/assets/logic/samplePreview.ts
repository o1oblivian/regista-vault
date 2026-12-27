import { isSampleId } from '@/domain/assets/sampleItems';
import { roundMoney } from '@/lib/money';
import type { Asset } from '@/types/asset';

import { computePortfolioStats } from './assetSelectors';
import type { CategoryChoice } from './categoryCounts';
import type { PortfolioStats } from '../types';

/** The line under Cost basis once the figure is the owner's own items. */
export const RECORDED_COST_BASIS = 'Based on recorded purchase cost';

/** The line under Cost basis while the only items on screen are samples. */
export const SAMPLE_PREVIEW_BASIS = 'Sample preview · Based on sample purchase cost';

/** The line under Cost basis while the figure counts items the list cannot show. */
export const LOCKED_VAULT_BASIS = 'Includes items in the locked Luxury Vault';

function isLive(asset: Asset): boolean {
  return asset.listingStatus !== 'sold';
}

/** A saved item of the owner's. Samples and sold records are not it. */
export function isRealHolding(asset: Asset): boolean {
  return isLive(asset) && !isSampleId(asset.id);
}

/**
 * The home total is a sample preview only while the vault has no real items and at least one sample is loaded.
 * One saved item ends it: the samples are removed, and the figure is the owner's from then on.
 */
export function isSamplePreview(assets: readonly Asset[]): boolean {
  return !assets.some(isRealHolding) && assets.some((asset) => isSampleId(asset.id) && isLive(asset));
}

/**
 * Cost basis for the Assets screen. In preview it is the sample items (and the chart drawn from them).
 * Otherwise it is the owner's live items. The Sold archive does not change the figure. A chosen category does.
 *
 * `everything` also holds the items in a locked Luxury Vault. They count in the headline, so locking never lowers it,
 * and nowhere else: a category's figure or the chart would say what kind of thing is locked away.
 */
export function portfolioForHome(assets: readonly Asset[], category: CategoryChoice, everything: readonly Asset[] = assets): { stats: PortfolioStats; preview: boolean; includesLocked: boolean } {
  const preview = isSamplePreview(everything);
  const counts = (asset: Asset) => isLive(asset) && isSampleId(asset.id) === preview;
  const live = assets.filter(counts);
  const whole = category === 'all' || category === 'sold';
  const inView = whole ? live : live.filter((asset) => asset.category === category);
  const stats = computePortfolioStats(inView);
  const all = everything.filter(counts);
  if (!whole || all.length === live.length) return { stats, preview, includesLocked: false };
  return { stats: { ...stats, totalValue: roundMoney(all.reduce((sum, asset) => sum + asset.purchasePrice, 0)) }, preview, includesLocked: true };
}
