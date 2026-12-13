import { itemTaxRegion, taxTitle } from '@/domain/tax/taxRegions';
import { DOCUMENT_KIND_LABELS } from '@/features/vault/documentKinds';
import { formatMoney, getActiveCurrency } from '@/lib/money';
import type { Asset, VaultDocument } from '@/types/asset';

/** The parts of an item that say how its tax is recorded. */
type TaxFields = Pick<Asset, 'taxRegion' | 'originalCurrency' | 'currency' | 'gstPaid' | 'taxClaimable'>;

/** Where a stored document ends up. It follows the item it belongs to; a document has no class of its own. */
export type FilingDestination = 'work' | 'personal' | 'school' | 'collectible' | 'unclassified' | 'unlinked';

export interface Filing {
  destination: FilingDestination;
  /** A word or two for a tag on a row. */
  tag: string;
  /** One sentence for the person adding the document, saying where it lands and why. */
  hint: string;
  /** True when the document is embedded in a records pack: a receipt on a Work / Business or School / Kids item. */
  inRecordsPack: boolean;
}

/**
 * The single rule that files every document, whichever way it was added:
 * - It lands wherever its item is filed. The owner files the item (Work / Business, School / Kids, Personal or
 *   Collectible / Luxury); the document inherits that.
 * - Only receipts on a Work / Business or School / Kids item go into that file's records pack, and they count as
 *   "receipt on file". Other documents on those items stay with the item.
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
      inRecordsPack: false,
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
        inRecordsPack: isReceipt,
      };
    }
    case 'school': {
      const isReceipt = document.kind === 'receipt';
      return {
        destination: 'school',
        tag: 'School',
        hint: isReceipt
          ? `School / Kids records. Counts as a receipt on file for ${asset.name} and goes into its records pack.`
          : `School / Kids records. Kept with ${asset.name}; only receipts go into the pack.`,
        inRecordsPack: isReceipt,
      };
    }
    case 'collectible':
      return {
        destination: 'collectible',
        tag: 'Luxury',
        hint: `Luxury. Kept with ${asset.name} as part of its provenance.`,
        inRecordsPack: false,
      };
    case 'personal':
      return {
        destination: 'personal',
        tag: 'Personal',
        hint: `Personal. Kept with ${asset.name}; it is not part of a records pack.`,
        inRecordsPack: false,
      };
    default: {
      const kind = DOCUMENT_KIND_LABELS[document.kind];
      return {
        destination: 'unclassified',
        tag: kind,
        hint: `${asset.name} is not in a folder yet. This ${kind.toLowerCase()} stays with the item until you file the item.`,
        inRecordsPack: false,
      };
    }
  }
}

/**
 * The line under a saved document. A file on an item with no folder is named by what it is
 * (Receipt, Warranty). A file on a filed item also names that folder. A row with no file says so.
 */
export function documentStatusLine(
  document: Pick<VaultDocument, 'kind' | 'fileUri'>,
  asset: (Pick<Asset, 'name' | 'recordClass'> & Partial<TaxFields>) | undefined
): string {
  const kind = DOCUMENT_KIND_LABELS[document.kind];
  if ((document.fileUri ?? '').trim() === '') return `${kind} · No file`;
  const tag = fileDocument(document, asset).tag;
  const line = tag === kind ? kind : `${kind} · ${tag}`;
  const tax = documentTaxNote(document, asset);
  return tax === '' ? line : `${line} · ${tax}`;
}

/**
 * What the item's tax status adds to its receipt and warranty: a claimable mark, and on a receipt the tax amount
 * the owner entered. Blank when nothing was recorded, which is normal and never an error.
 */
export function documentTaxNote(
  document: Pick<VaultDocument, 'kind'>,
  asset: Partial<TaxFields> | undefined
): string {
  if (!asset || (document.kind !== 'receipt' && document.kind !== 'warranty')) return '';
  const parts: string[] = [];
  if (asset.taxClaimable === true) parts.push('Claimable');
  if (document.kind === 'receipt' && asset.gstPaid !== undefined && asset.gstPaid > 0) {
    const currency = asset.originalCurrency ?? asset.currency ?? getActiveCurrency();
    parts.push(`${taxTitle(itemTaxRegion({ ...asset, currency }).name)} ${formatMoney(asset.gstPaid, currency, true)}`);
  }
  return parts.join(' · ');
}
