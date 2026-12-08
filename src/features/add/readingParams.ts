import type { ExtractedFields } from '@/features/capture/extract/parseDocumentText';

/**
 * What a receipt read adds to the route params that open the item form. A value the scan or the search already
 * supplied (brand, model, serial) is kept; everything else is only a starting point the owner can change.
 */
export function paramsFromReading(
  found: ExtractedFields | null,
  draft: { brand?: string; modelNumber?: string; serialNumber?: string }
): Record<string, string> {
  if (!found) return {};
  const params: Record<string, string> = {};
  if (found.merchant) params.store = found.merchant;
  if (found.price !== undefined && found.price > 0) params.price = String(found.price);
  if (found.purchaseDate) params.purchaseDate = found.purchaseDate;
  if (found.serialNumber && !draft.serialNumber?.trim()) params.serialNumber = found.serialNumber;
  if (found.brand && !draft.brand?.trim()) params.brand = found.brand;
  if (found.modelNumber && !draft.modelNumber?.trim()) params.modelNumber = found.modelNumber;
  return params;
}
