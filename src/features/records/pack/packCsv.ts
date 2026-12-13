import { isPackClass, recordClassLabel, workUseOf } from '@/domain/records/recordClass';
import { claimValuesOf } from '@/features/claims/valuation';
import { kindLabel } from '@/features/registry/registry';
import { toCsv, type CsvCell } from '@/lib/csv';
import { todayIso } from '@/lib/dates';

import { PACK_DISCLAIMER } from '../disclaimers';
import type { PackItem } from './packItems';

const HEADER: readonly string[] = [
  'Item',
  'Brand',
  'Model',
  'Serial number',
  'Type',
  'Record class (owner-chosen)',
  'Work / school use % (owner-recorded)',
  'Purchase date',
  'Purchased from',
  'Purchase price',
  'Currency',
  'Receipts on file',
  'Receipt files',
  'Location',
  'Replacement cost',
  'Replacement cost source',
  'Cash value (ACV)',
  'Cash value source',
  'Value currency',
  'Second name',
];

const SOURCE_LABELS = { owner: 'Owner-stated', 'purchase-price': 'Purchase price used', estimate: 'Estimate' } as const;

/**
 * The selected items as a spreadsheet, in the order given. Values are exactly what the owner entered, except the
 * last columns before the second name: replacement cost and cash value, each labelled as owner-stated or as the
 * estimate Regista used because none was entered. The disclaimer closes the file.
 */
export function buildPackCsv(items: readonly PackItem[], today: string = todayIso()): string {
  const rows: CsvCell[][] = items.map(({ asset, receipts }) => {
    const values = claimValuesOf(asset, today);
    return [
      asset.name,
      asset.brand,
      asset.modelNumber,
      asset.serialNumber,
      kindLabel(asset),
      recordClassLabel(asset),
      isPackClass(asset.recordClass) ? workUseOf(asset) : null,
      asset.purchaseDate,
      asset.store,
      asset.originalPrice ?? asset.purchasePrice,
      asset.originalCurrency ?? asset.currency,
      receipts.filter((receipt) => !receipt.missing).length,
      receipts.map((receipt) => (receipt.missing ? `${receipt.title} (file missing from the device)` : receipt.title)).join('; '),
      asset.location,
      values.replacement,
      SOURCE_LABELS[values.replacementSource],
      values.acv,
      SOURCE_LABELS[values.acvSource],
      values.currency,
      asset.secondName ?? '',
    ];
  });
  return toCsv([HEADER, ...rows, [], [PACK_DISCLAIMER]]);
}
