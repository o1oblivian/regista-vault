import type { PackClass } from '@/domain/records/recordClass';
import { isClaimable } from '@/features/tax/taxStatus';
import type { Asset } from '@/types/asset';

/** Items the owner has filed under one record class (Work / Business or School / Kids), newest purchase first. */
export function recordAssets<T extends Pick<Asset, 'recordClass' | 'purchaseDate'>>(assets: readonly T[], recordClass: PackClass): T[] {
  return assets.filter((asset) => asset.recordClass === recordClass).sort((a, b) => b.purchaseDate.localeCompare(a.purchaseDate));
}

/** Which of a file's items its list shows: all of them, or only the ones the owner marked claimable. */
export type RecordsShow = 'all' | 'claimable';

export function showRecords<T extends Pick<Asset, 'taxClaimable'>>(assets: readonly T[], show: RecordsShow): T[] {
  return show === 'claimable' ? assets.filter(isClaimable) : [...assets];
}

export interface RecordsSummary {
  count: number;
  /** Sum of the prices the owner recorded. */
  totalSpend: number;
  /** Sum of the GST amounts the owner typed in from receipts. Not calculated, and not checked against anything. */
  gstRecorded: number;
  /** How many items have a GST amount entered. */
  gstEntered: number;
  /** How many items have at least one receipt on file. */
  withReceipt: number;
}

function cents(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Plain totals of what the owner recorded for a file's items. No deductions, no claims. */
export function summariseRecords(
  assets: readonly Pick<Asset, 'id' | 'purchasePrice' | 'gstPaid'>[],
  receiptIds: ReadonlySet<string>
): RecordsSummary {
  let totalSpend = 0;
  let gstRecorded = 0;
  let gstEntered = 0;
  let withReceipt = 0;
  for (const asset of assets) {
    totalSpend += asset.purchasePrice;
    if (asset.gstPaid !== undefined) {
      gstRecorded += asset.gstPaid;
      gstEntered += 1;
    }
    if (receiptIds.has(asset.id)) withReceipt += 1;
  }
  return { count: assets.length, totalSpend: cents(totalSpend), gstRecorded: cents(gstRecorded), gstEntered, withReceipt };
}
