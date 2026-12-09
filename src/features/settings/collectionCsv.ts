import { toCsv, type CsvCell } from '@/lib/csv';
import type { Asset } from '@/types/asset';

import { CATEGORY_LABELS } from '../assets/categories';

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
];

/** The whole collection as a spreadsheet: one row per item, prices as plain numbers, dates as ISO. */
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
  ]);
  return toCsv([HEADER, ...rows]);
}
