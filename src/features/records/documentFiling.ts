import type { Asset, VaultDocument } from '@/types/asset';

/** Where a stored document ends up. It follows the item it belongs to; a document has no class of its own. */
export type FilingDestination = 'work' | 'personal' | 'collectible' | 'unclassified' | 'unlinked';

export interface Filing {
  destination: FilingDestination;
  /** A word or two for a tag on a row. */
  tag: string;
  /** One sentence for the person adding the document, saying where it lands and why. */
  hint: string;
  /** True when the document is embedded in a Work records pack: a receipt on a Work / Business item. */
  inWorkPack: boolean;
}

/**
 * The single rule that files every document, whichever way it was added:
 * - It lands wherever its item is filed. The owner files the item (Work / Business, Personal or Collectible /
 *   Luxury); the document inherits that.
 * - Only receipts on a Work / Business item go into a Work records pack, and they count as "receipt on file".
 *   Other work documents stay with the item.
 * - A document with no item, or whose item has no record class yet, is not part of any records pack.
 * This is a filing rule for collating records. It never says what anyone may claim; that stays with the owner
 * and their accountant.
 */
export function fileDocument(
  document: Pick<VaultDocument, 'kind'>,
  asset: Pick<Asset, 'name' | 'recordClass'> | undefined
): Filing {
  if (!asset) {
    return {
      destination: 'unlinked',
      tag: 'Unfiled',
      hint: 'Not linked to an item, so it is in no record. Link it to an item to file it.',
      inWorkPack: false,
    };
  }

  switch (asset.recordClass) {
    case 'work': {
      const isReceipt = document.kind === 'receipt';
      return {
        destination: 'work',
        tag: 'Work',
        hint: isReceipt
          ? `Work records. Counts as a receipt on file for ${asset.name} and goes into its records pack.`
          : `Work records. Kept with ${asset.name}; only receipts go into the pack.`,
        inWorkPack: isReceipt,
      };
    }
    case 'collectible':
      return {
        destination: 'collectible',
        tag: 'Luxury',
        hint: `Luxury & Vault. Kept with ${asset.name} as part of its provenance.`,
        inWorkPack: false,
      };
    case 'personal':
      return {
        destination: 'personal',
        tag: 'Personal',
        hint: `Personal. Kept with ${asset.name}; it is not part of a Work records pack.`,
        inWorkPack: false,
      };
    default:
      return {
        destination: 'unclassified',
        tag: 'Not filed',
        hint: `${asset.name} is not filed as Work, Personal or Luxury yet. File the item as Work / Business and its receipts join Work records.`,
        inWorkPack: false,
      };
  }
}
