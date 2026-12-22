import { isoFromTimestamp } from '@/services/dossier/format';
import type { Asset, VaultDocument } from '@/types/asset';

export type ReceiptFileKind = 'image' | 'pdf' | 'other';

const IMAGE_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif', 'heic', 'heif']);

export function receiptFileKind(uri: string, mimeType?: string): ReceiptFileKind {
  if (mimeType?.startsWith('image/')) return 'image';
  if (mimeType === 'application/pdf') return 'pdf';
  const extension = /\.([a-z0-9]{2,5})(?:\?.*)?$/i.exec(uri)?.[1]?.toLowerCase() ?? '';
  if (extension === 'pdf') return 'pdf';
  return IMAGE_EXTENSIONS.has(extension) ? 'image' : 'other';
}

/** A receipt file on record for an item, before it is read from disk. */
export interface ReceiptRef {
  title: string;
  fileUri: string;
  /** `YYYY-MM-DD` the receipt was filed in Regista. */
  filedOn: string;
  kind: ReceiptFileKind;
}

/** A receipt as it goes into the pack: `dataUri` is the image inlined for the PDF, or null when it cannot be embedded. */
export interface PackReceipt extends ReceiptRef {
  dataUri: string | null;
  /** The file is recorded but no longer on this device. */
  missing?: boolean;
  /** Why an image receipt that is on the device could not be read. */
  readError?: string;
}

export interface PackItem {
  asset: Asset;
  receipts: PackReceipt[];
  /** Warranty card images attached after the receipts. Absent on older pack fixtures. */
  warranties?: PackReceipt[];
}

/**
 * Every receipt on record for one item: its receipt documents (oldest first) plus the primary receipt when
 * no document row points at the same file.
 */
export function receiptRefsFor(asset: Asset, documents: readonly VaultDocument[]): ReceiptRef[] {
  const refs = documents
    .filter((document) => document.assetId === asset.id && document.kind === 'receipt')
    .sort((a, b) => a.createdAt - b.createdAt)
    .map(
      (document): ReceiptRef => ({
        title: document.title,
        fileUri: document.fileUri,
        filedOn: isoFromTimestamp(document.createdAt),
        kind: receiptFileKind(document.fileUri, document.mimeType),
      })
    );
  if (asset.receiptUrl && !refs.some((ref) => ref.fileUri === asset.receiptUrl)) {
    refs.unshift({
      title: `${asset.name} receipt`,
      fileUri: asset.receiptUrl,
      filedOn: asset.purchaseDate,
      kind: receiptFileKind(asset.receiptUrl),
    });
  }
  return refs;
}

/** Warranty cards filed for one item, oldest first. They go into the PDF the same way receipt images do. */
export function warrantyRefsFor(asset: Asset, documents: readonly VaultDocument[]): ReceiptRef[] {
  return documents
    .filter((document) => document.assetId === asset.id && document.kind === 'warranty')
    .sort((a, b) => a.createdAt - b.createdAt)
    .map(
      (document): ReceiptRef => ({
        title: document.title,
        fileUri: document.fileUri,
        filedOn: isoFromTimestamp(document.createdAt),
        kind: receiptFileKind(document.fileUri, document.mimeType),
      })
    );
}

/** Oldest purchase first, so the schedule and the receipt pages read in the order things were bought. */
export function sortForPack<T extends { asset: Pick<Asset, 'purchaseDate' | 'name'> }>(items: readonly T[]): T[] {
  return [...items].sort(
    (a, b) => a.asset.purchaseDate.localeCompare(b.asset.purchaseDate) || a.asset.name.localeCompare(b.asset.name)
  );
}

export interface PackSummary {
  itemCount: number;
  withReceipt: number;
  withoutReceipt: number;
  /** Receipt pages that will appear in the PDF. */
  embeddedReceipts: number;
  /** Receipt files that could not be placed in the PDF (PDF or unreadable files) but are on the device. */
  notEmbedded: number;
  /** Receipt files that are recorded but no longer on the device. */
  missingFiles: number;
  total: number;
}

export function summarisePack(items: readonly PackItem[]): PackSummary {
  let embeddedReceipts = 0;
  let notEmbedded = 0;
  let missingFiles = 0;
  let total = 0;
  let withReceipt = 0;
  for (const { asset, receipts } of items) {
    total += asset.purchasePrice;
    // A receipt whose file is gone does not count as one on file.
    if (receipts.some((receipt) => !receipt.missing)) withReceipt += 1;
    for (const receipt of receipts) {
      if (receipt.missing) missingFiles += 1;
      else if (receipt.dataUri) embeddedReceipts += 1;
      else notEmbedded += 1;
    }
  }
  return {
    itemCount: items.length,
    withReceipt,
    withoutReceipt: items.length - withReceipt,
    embeddedReceipts,
    notEmbedded,
    missingFiles,
    total: Math.round(total * 100) / 100,
  };
}
