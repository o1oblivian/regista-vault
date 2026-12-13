import type { Asset, AssetStatus } from '@/types/asset';

/**
 * Ownership evidence. Fully verified means a receipt together with a warranty card, or a serial
 * number together with proof of purchase (a receipt or a warranty card). Any one of those pieces
 * alone is partial; nothing is unverified.
 */
export function deriveAssetStatus(
  asset: Pick<Asset, 'serialNumber' | 'receiptUrl'> & { warrantyCardUrl?: string }
): AssetStatus {
  const hasSerial = Boolean(asset.serialNumber);
  const hasReceipt = Boolean(asset.receiptUrl);
  const hasWarrantyCard = Boolean(asset.warrantyCardUrl);
  const hasProof = hasReceipt || hasWarrantyCard;

  if ((hasReceipt && hasWarrantyCard) || (hasSerial && hasProof)) return 'verified';
  return hasSerial || hasProof ? 'partial' : 'unverified';
}
