import type { Asset, VaultDocument } from '@/types/asset';

/** The item's receipt file when it was saved on the item and not also filed as its own document. */
export function looseReceipt(asset: Asset, documents: readonly VaultDocument[]): VaultDocument | null {
  const uri = asset.receiptUrl?.trim() ?? '';
  if (
    uri === '' ||
    documents.some((document) => document.fileUri === uri || (document.kind === 'receipt' && document.fileUri.trim() !== ''))
  ) {
    return null;
  }
  return {
    id: `receipt-${asset.id}`,
    assetId: asset.id,
    kind: 'receipt',
    title: `${asset.name} receipt`,
    fileUri: uri,
    createdAt: 0,
  };
}

/** Marks the stand-in document made by `looseReceipt`, which has no row of its own to open. */
export function isLooseReceipt(document: VaultDocument): boolean {
  return document.id.startsWith('receipt-');
}
