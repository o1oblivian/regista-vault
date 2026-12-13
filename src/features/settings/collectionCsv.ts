import { CATEGORY_LABELS } from '@/domain/assets/categories';
import { RECORD_CLASS_LABELS, isPackClass, workUseOf } from '@/domain/records/recordClass';
import { isClaimable } from '@/features/tax/taxStatus';
import { toCsv, type CsvCell } from '@/lib/csv';
import type { Asset } from '@/types/asset';

/**
 * The last three columns say how the owner filed the item. The importer reads columns by name and ignores the
 * ones it does not know, so a spreadsheet with them still imports.
 */
const HEADER: readonly string[] = [
  'Name',
  'Brand',
  'Model',
  'Category',
  'Serial number',
  'Purchase date',
  'Purchase price',
  'Currency',
  'Purchased from',
  'Warranty provider',
  'Warranty ends',
  'Location',
  'Proof status',
  'Next service',
  'Second name',
  'Filed as',
  'Tax deductible / claimable',
  'Use % (owner-recorded)',
];

/** The collection, or the part of it the owner chose, as a spreadsheet: one row per item, prices as plain numbers, dates as ISO. */
export function buildCollectionCsv(assets: readonly Asset[]): string {
  const rows: CsvCell[][] = assets.map((asset) => [
    asset.name,
    asset.brand,
    asset.modelNumber,
    CATEGORY_LABELS[asset.category],
    asset.serialNumber,
    asset.purchaseDate,
    asset.originalPrice ?? asset.purchasePrice,
    asset.originalCurrency ?? asset.currency,
    asset.store,
    asset.warrantyProvider,
    asset.warrantyEndDate,
    asset.location,
    asset.status,
    asset.nextServiceDate,
    asset.secondName ?? '',
    asset.recordClass ? RECORD_CLASS_LABELS[asset.recordClass] : '',
    isClaimable(asset) ? 'Yes' : '',
    isPackClass(asset.recordClass) || isClaimable(asset) ? workUseOf(asset) : '',
  ]);
  return toCsv([HEADER, ...rows]);
}
