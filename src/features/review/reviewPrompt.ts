import { isSampleId } from '@/domain/assets/sampleItems';
import type { Asset } from '@/types/asset';

/**
 * Moments worth asking at: Regista has just done something visible for the owner.
 * `item` is a filled vault; `export` / `dossier` are after a successful share of their records.
 */
export type ReviewMoment = 'export' | 'dossier' | 'item';

/** Own items on the phone before the owner is asked: enough to have used the app for real. */
export const REVIEW_ITEM_THRESHOLD = 3;

/** The owner's own items. Sample items never count. */
export function countOwnItems(assets: readonly Pick<Asset, 'id'>[]): number {
  return assets.filter((asset) => !isSampleId(asset.id)).length;
}

/**
 * Own items that have a receipt on file. Kept for tests and older call sites; the home prompt uses
 * `countOwnItems` so Ads users who skip receipts still get asked once.
 */
export function countItemsWithProof(assets: readonly Pick<Asset, 'id' | 'receiptUrl'>[]): number {
  return assets.filter((asset) => !isSampleId(asset.id) && Boolean(asset.receiptUrl)).length;
}

/**
 * Whether to ask for a store rating now. Once, ever: after the first successful export or dossier share, or once
 * the third own item is on the phone, whichever comes first. The system decides whether the box actually shows.
 */
export function shouldAskForReview(input: {
  alreadyAsked: boolean;
  moment: ReviewMoment;
  /** Own items on the phone, for the `item` moment. */
  itemsWithProof?: number;
}): boolean {
  if (input.alreadyAsked) return false;
  if (input.moment === 'export' || input.moment === 'dossier') return true;
  return (input.itemsWithProof ?? 0) >= REVIEW_ITEM_THRESHOLD;
}
