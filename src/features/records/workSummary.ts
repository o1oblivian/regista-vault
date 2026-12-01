import type { Asset } from '@/types/asset';

/** Items the owner has filed as Work / Business, newest purchase first. */
export function workAssets<T extends Pick<Asset, 'recordClass' | 'purchaseDate'>>(assets: readonly T[]): T[] {
  return assets.filter((asset) => asset.recordClass === 'work').sort((a, b) => b.purchaseDate.localeCompare(a.purchaseDate));
}

export interface WorkSummary {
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

/** Plain totals of what the owner recorded for their work items. No deductions, no claims. */
export function summariseWork(
  assets: readonly Pick<Asset, 'id' | 'purchasePrice' | 'gstPaid'>[],
  receiptIds: ReadonlySet<string>
): WorkSummary {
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
