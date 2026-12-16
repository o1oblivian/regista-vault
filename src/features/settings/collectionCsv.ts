import { CATEGORY_LABELS } from '@/domain/assets/categories';
import { WORK_SPEC, workSpec } from '@/domain/assets/workRecord';
import { RECORD_CLASS_LABELS, isPackClass, workUseOf } from '@/domain/records/recordClass';
import { scheduleFigures } from '@/features/records/pack/accountantSchedule';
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
  'Business name',
  'Ex-GST cost',
  'GST / VAT amount',
  'GST / VAT claimable',
  'Depreciation',
  'Asset tag',
  'Assigned to',
  'Supplier ABN',
  'Invoice number',
];

function money(cents: number): string {
  return (cents / 100).toFixed(2);
}

/** Work rows carry the register figures. A household row leaves them blank. */
function workCells(asset: Asset, businessName: string): CsvCell[] {
  if (asset.recordClass !== 'work') return ['', '', '', '', '', '', '', '', ''];
  const figures = scheduleFigures(asset);
  return [
    businessName.trim(),
    money(figures.exGstCents),
    money(figures.gstCents),
    isClaimable(asset) ? money(figures.gstCreditCents) : '',
    workSpec(asset.specs, WORK_SPEC.depreciation) || figures.classification,
    workSpec(asset.specs, WORK_SPEC.assetTag),
    workSpec(asset.specs, WORK_SPEC.assigned),
    workSpec(asset.specs, WORK_SPEC.abn),
    workSpec(asset.specs, WORK_SPEC.invoice),
  ];
}

/** The collection, or the part of it the owner chose, as a spreadsheet: one row per item, prices as plain numbers, dates as ISO. */
export function buildCollectionCsv(assets: readonly Asset[], businessName = ''): string {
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
    ...workCells(asset, businessName),
  ]);
  return toCsv([HEADER, ...rows]);
}
