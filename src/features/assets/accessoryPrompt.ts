import { isSampleId } from '@/domain/assets/sampleItems';
import type { Asset } from '@/types/asset';

/** The price actually paid, which is what the setup screen confirms. */
export function paidPrice(asset: Pick<Asset, 'originalPrice' | 'purchasePrice'>): number {
  return asset.originalPrice ?? asset.purchasePrice;
}

/**
 * The optional accessory card after a save. It waits until the price and the store are both known, stays off
 * for a sample or an item that is already an accessory, and stays off while the guest account sheet is due.
 */
export function shouldAskAccessory(input: {
  asset: Pick<Asset, 'id' | 'category' | 'originalPrice' | 'purchasePrice' | 'store'> | null | undefined;
  alreadyAsked: boolean | undefined;
  accountOfferPending: boolean | undefined;
}): boolean {
  if (!input.asset || input.alreadyAsked !== false || input.accountOfferPending !== false) return false;
  if (isSampleId(input.asset.id) || input.asset.category === 'accessories') return false;
  if (paidPrice(input.asset) <= 0) return false;
  return Boolean(input.asset.store?.trim());
}
