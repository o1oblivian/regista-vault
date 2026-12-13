import type { Asset, RecordClass, VaultDocument } from '@/types/asset';

/**
 * Records are filed under a label the owner chooses. These are filing labels for collating records, not tax
 * classifications: Regista never assigns one and never decides what an item means for anyone's tax position.
 */
export const RECORD_CLASS_LABELS: Record<RecordClass, string> = {
  work: 'Work / Business',
  personal: 'Personal',
  school: 'School / Kids',
  collectible: 'Collectible / Luxury',
};

export const UNCLASSIFIED_LABEL = 'Unclassified';

/**
 * The files that carry a claim switch, a share of use and their own records pack and Home tab. Personal and
 * Collectible / Luxury items are listed and exported with the whole collection instead.
 */
export const PACK_CLASSES = ['work', 'school'] as const;
export type PackClass = (typeof PACK_CLASSES)[number];

export function isPackClass(recordClass: RecordClass | '' | undefined): recordClass is PackClass {
  return recordClass === 'work' || recordClass === 'school';
}

/** How the owner's share of use is worded for a file: "70% business use" or "70% school use". */
export function shareNoun(recordClass: RecordClass | '' | undefined): 'business use' | 'school use' {
  return recordClass === 'school' ? 'school use' : 'business use';
}

/** The heading for that share on a detail row or a pack: "Work use" or "School use". */
export function shareHeading(recordClass: RecordClass | '' | undefined): 'Work use' | 'School use' {
  return recordClass === 'school' ? 'School use' : 'Work use';
}

export type RecordFilter = 'all' | RecordClass | 'unclassified';

export function recordClassLabel(asset: Pick<Asset, 'recordClass'>): string {
  return asset.recordClass ? RECORD_CLASS_LABELS[asset.recordClass] : UNCLASSIFIED_LABEL;
}

export function matchesRecordFilter(asset: Pick<Asset, 'recordClass'>, filter: RecordFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'unclassified') return asset.recordClass === undefined;
  return asset.recordClass === filter;
}

/** How many items sit under each filter, so the control only offers choices that hold something. */
export function tallyByRecordClass(assets: readonly Pick<Asset, 'recordClass'>[]): Record<RecordFilter, number> {
  const counts: Record<RecordFilter, number> = { all: assets.length, work: 0, personal: 0, school: 0, collectible: 0, unclassified: 0 };
  for (const asset of assets) counts[asset.recordClass ?? 'unclassified'] += 1;
  return counts;
}

/** The share of use the owner recorded for a work or school item. Items without a value are treated as 100. */
export function workUseOf(asset: Pick<Asset, 'workUsePct'>): number {
  return asset.workUsePct ?? 100;
}

/** Parses a whole percentage from 1 to 100, or null when the text is anything else. */
export function parseWorkUse(text: string): number | null {
  const trimmed = text.trim().replace(/%$/, '').trim();
  if (!/^\d{1,3}$/.test(trimmed)) return null;
  const value = Number(trimmed);
  return value >= 1 && value <= 100 ? value : null;
}

/** Ids of the assets that have at least one receipt on file: a receipt document or the primary receipt. */
export function assetIdsWithReceipt(
  assets: readonly Pick<Asset, 'id' | 'receiptUrl'>[],
  documents: readonly Pick<VaultDocument, 'assetId' | 'kind'>[]
): Set<string> {
  const ids = new Set<string>();
  for (const asset of assets) if (asset.receiptUrl) ids.add(asset.id);
  for (const document of documents) if (document.kind === 'receipt' && document.assetId) ids.add(document.assetId);
  return ids;
}

/** `present`: a receipt file is on the device. `missing`: a receipt is recorded but none of its files is here. `none`: nothing recorded. */
export type ReceiptFileState = 'present' | 'missing' | 'none';

/** Per item, whether its receipt is really on this device, not only recorded. */
export function receiptFileStates(
  assets: readonly Pick<Asset, 'id' | 'receiptUrl'>[],
  documents: readonly Pick<VaultDocument, 'assetId' | 'kind' | 'fileUri'>[],
  isPresent: (uri: string) => boolean
): Map<string, ReceiptFileState> {
  const states = new Map<string, ReceiptFileState>();
  for (const asset of assets) {
    const uris = new Set<string>();
    if (asset.receiptUrl) uris.add(asset.receiptUrl);
    for (const document of documents) {
      if (document.kind === 'receipt' && document.assetId === asset.id && document.fileUri) uris.add(document.fileUri);
    }
    states.set(asset.id, uris.size === 0 ? 'none' : [...uris].some(isPresent) ? 'present' : 'missing');
  }
  return states;
}