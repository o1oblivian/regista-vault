import { isSampleId } from '@/domain/assets/sampleItems';
import type { Asset } from '@/types/asset';

/** The moments worth asking at: Regista has just done something for the owner that they can see. */
export type ReviewMoment = 'export' | 'item';

/** Items with a receipt on file before the owner is asked: by then the app has shown what it is for. */
export const REVIEW_ITEM_THRESHOLD = 3;

/** The owner's own items that have a receipt on file. Sample items never count. */
export function countItemsWithProof(assets: readonly Pick<Asset, 'id' | 'receiptUrl'>[]): number {
  return assets.filter((asset) => !isSampleId(asset.id) && Boolean(asset.receiptUrl)).length;
}

/**
 * Whether to ask for a store rating now. Once, ever: after the first successful export, or once the third item with a
 * receipt is saved, whichever comes first. The system decides whether the box actually shows.
 */
export function shouldAskForReview(input: {
  alreadyAsked: boolean;
  moment: ReviewMoment;
  /** Items with a receipt on file, for the `item` moment. */
  itemsWithProof?: number;
}): boolean {
  if (input.alreadyAsked) return false;
  if (input.moment === 'export') return true;
  return (input.itemsWithProof ?? 0) >= REVIEW_ITEM_THRESHOLD;
}
