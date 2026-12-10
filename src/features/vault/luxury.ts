import type { Asset, AssetCategory, VaultDocument } from '@/types/asset';

/**
 * Categories that always belong in the Luxury & Vault view, whatever record class the owner chose. Art & Collectibles
 * is here because the vault is for high-value collectibles, and a certificate of authenticity is expected for them.
 */
export const LUXURY_CATEGORIES: readonly AssetCategory[] = ['watches', 'jewellery', 'bags', 'collectibles'];

/** High-value collectibles, horology and luxury goods: anything filed as Collectible, or in a luxury category. */
export function isLuxuryAsset(asset: Pick<Asset, 'recordClass' | 'category'>): boolean {
  return asset.recordClass === 'collectible' || LUXURY_CATEGORIES.includes(asset.category);
}

/** Luxury items, most valuable first. */
export function luxuryAssets<T extends Pick<Asset, 'recordClass' | 'category' | 'purchasePrice'>>(assets: readonly T[]): T[] {
  return assets.filter(isLuxuryAsset).sort((a, b) => b.purchasePrice - a.purchasePrice);
}

/** What backs up ownership of one item: a recorded serial, a receipt, and a certificate or warranty card. */
export interface Provenance {
  serial: boolean;
  receipt: boolean;
  certificate: boolean;
}

export function provenanceOf(
  asset: Pick<Asset, 'id' | 'serialNumber' | 'receiptUrl'>,
  documents: readonly Pick<VaultDocument, 'assetId' | 'kind'>[]
): Provenance {
  const own = documents.filter((document) => document.assetId === asset.id);
  return {
    serial: (asset.serialNumber ?? '').trim() !== '',
    receipt: Boolean(asset.receiptUrl) || own.some((document) => document.kind === 'receipt'),
    certificate: own.some((document) => document.kind === 'warranty'),
  };
}

/**
 * Whether a certificate or warranty card is a normal thing to have for this piece. Watches, jewellery, bags and
 * art usually come with one; a lounge chair filed as a collectible usually does not, so its absence is not a gap.
 */
export function certificateExpected(asset: { category?: AssetCategory }): boolean {
  return asset.category === undefined || LUXURY_CATEGORIES.includes(asset.category);
}

/** What is still missing for one piece, in plain words. Empty when nothing is missing. */
export function provenanceGaps(asset: { category?: AssetCategory }, provenance: Provenance): string[] {
  const gaps: string[] = [];
  if (!provenance.serial) gaps.push('No serial');
  if (!provenance.receipt) gaps.push('No receipt');
  if (!provenance.certificate && certificateExpected(asset)) gaps.push('No certificate');
  return gaps;
}

export interface LuxurySummary {
  count: number;
  /** Sum of the purchase prices the owner recorded. Not an appraisal. */
  totalValue: number;
  serialsRecorded: number;
  withReceipt: number;
  withCertificate: number;
  /** Pieces with nothing missing: a serial, a receipt, and a certificate where one is expected. */
  fullyDocumented: number;
}

export function summariseLuxury(
  assets: readonly (Pick<Asset, 'id' | 'purchasePrice' | 'serialNumber' | 'receiptUrl'> & { category?: AssetCategory })[],
  documents: readonly Pick<VaultDocument, 'assetId' | 'kind'>[]
): LuxurySummary {
  let totalValue = 0;
  let serialsRecorded = 0;
  let withReceipt = 0;
  let withCertificate = 0;
  let fullyDocumented = 0;
  for (const asset of assets) {
    totalValue += asset.purchasePrice;
    const provenance = provenanceOf(asset, documents);
    if (provenance.serial) serialsRecorded += 1;
    if (provenance.receipt) withReceipt += 1;
    if (provenance.certificate) withCertificate += 1;
    if (provenanceGaps(asset, provenance).length === 0) fullyDocumented += 1;
  }
  return { count: assets.length, totalValue: Math.round(totalValue * 100) / 100, serialsRecorded, withReceipt, withCertificate, fullyDocumented };
}
