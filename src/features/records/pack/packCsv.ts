import { toCsv, type CsvCell } from '@/lib/csv';
import { kindLabel } from '@/features/registry/registry';

import { PACK_DISCLAIMER } from '../disclaimers';
import { recordClassLabel, workUseOf } from '../recordClass';
import type { PackItem } from './packItems';

const HEADER: readonly string[] = [
  'Item',
  'Brand',
  'Model',
  'Serial number',
  'Type',
  'Record class (owner-chosen)',
  'Work use % (owner-recorded)',
  'Purchase date',
  'Purchased from',
  'Purchase price',
  'Currency',
  'Receipts on file',
  'Receipt files',
  'Location',
];

/**
 * The selected items as a spreadsheet, in the order given. Values are exactly what the owner entered; nothing
 * is calculated beyond the item rows. The disclaimer closes the file.
 */
export function buildPackCsv(items: readonly PackItem[]): string {
  const rows: CsvCell[][] = items.map(({ asset, receipts }) => [
    asset.name,
    asset.brand,
    asset.modelNumber,
    asset.serialNumber,
    kindLabel(asset),
    recordClassLabel(asset),
    asset.recordClass === 'work' ? workUseOf(asset) : null,
    asset.purchaseDate,
    asset.store,
    asset.originalPrice ?? asset.purchasePrice,
    asset.originalCurrency ?? asset.currency,
    receipts.length,
    receipts.map((receipt) => receipt.title).join('; '),
    asset.location,
  ]);
  return toCsv([HEADER, ...rows, [], [PACK_DISCLAIMER]]);
}
