import { CATEGORY_LABELS } from '@/features/assets/categories';
import { toCsv, type CsvCell } from '@/lib/csv';
import type { Asset } from '@/types/asset';

import { workUseOf } from '../recordClass';

/**
 * The purchase cost, net of GST, below which an item is labelled "Instant Asset Write-Off Eligible" in the
 * schedule. This is a plain threshold test on the figures entered. The real rule depends on the business and
 * the financial year, so it is one named constant to be checked and updated, never buried in a formula.
 */
export const INSTANT_WRITE_OFF_THRESHOLD_AUD = 20_000;

export const ELIGIBLE_LABEL = 'Instant Asset Write-Off Eligible';
export const DEPRECIATION_LABEL = 'Capital Depreciation Asset';

export const SCHEDULE_DISCLAIMER =
  'IMPORTANT: These figures are calculated by Regista from the prices, work-use percentages and receipts entered by the owner, using the formulas in the column headings (GST = total price / 11). Regista does not provide tax advice and has not determined that any amount can be claimed. GST credits apply only to GST-registered businesses. The write-off label is a threshold test against a net cost of AUD ' +
  `${INSTANT_WRITE_OFF_THRESHOLD_AUD.toLocaleString('en-AU')}; the correct rule depends on your business and financial year. Confirm every figure and classification with a registered tax agent before lodging.`;

export const SCHEDULE_HEADER: readonly string[] = [
  'Date of Purchase (DD/MM/YYYY)',
  'Asset Description & Model',
  'Category',
  'Serial Number',
  'Store / Supplier',
  'Total Purchase Price AUD (Gross)',
  'GST Paid (Total Price / 11)',
  'Business / Sole Trader Use %',
  'Claimable GST Credit (GST Paid * Business Use %)',
  'Net Depreciable Basis / Tax Deduction ((Total Price - GST Paid) * Business Use %)',
  'Tax Classification',
  'Receipt / Invoice File Reference',
];

/** A receipt file on record, with its name and the SHA-256 of its bytes (null when the file cannot be read). */
export interface ScheduleReceipt {
  fileName: string;
  sha256: string | null;
}

export interface ScheduleItem {
  asset: Asset;
  receipts: readonly ScheduleReceipt[];
}

/** Every figure for one row, in whole cents, so nothing drifts through floating point. */
export interface ScheduleFigures {
  grossCents: number;
  gstCents: number;
  usePct: number;
  gstCreditCents: number;
  basisCents: number;
  classification: string;
}

export function scheduleFigures(asset: Pick<Asset, 'purchasePrice' | 'originalPrice' | 'workUsePct'>): ScheduleFigures {
  const grossCents = Math.round((asset.originalPrice ?? asset.purchasePrice) * 100);
  const gstCents = Math.round(grossCents / 11);
  const usePct = workUseOf(asset);
  const netCents = grossCents - gstCents;
  return {
    grossCents,
    gstCents,
    usePct,
    gstCreditCents: Math.round((gstCents * usePct) / 100),
    basisCents: Math.round((netCents * usePct) / 100),
    classification: netCents < INSTANT_WRITE_OFF_THRESHOLD_AUD * 100 ? ELIGIBLE_LABEL : DEPRECIATION_LABEL,
  };
}

const money = (cents: number): string => (cents / 100).toFixed(2);

/** `2026-03-14` becomes `14/03/2026`. Anything that is not an ISO date is passed through. */
export function ddmmyyyy(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : iso;
}

export function receiptReference(receipts: readonly ScheduleReceipt[]): string {
  if (receipts.length === 0) return 'No receipt on file';
  return receipts.map((receipt) => `${receipt.fileName} (SHA-256 ${receipt.sha256 ?? 'unreadable'})`).join('; ');
}

export interface ScheduleTotals {
  grossCents: number;
  gstCreditCents: number;
  basisCents: number;
  receiptFiles: number;
  itemsWithReceipt: number;
}

export function scheduleTotals(items: readonly ScheduleItem[]): ScheduleTotals {
  const totals: ScheduleTotals = { grossCents: 0, gstCreditCents: 0, basisCents: 0, receiptFiles: 0, itemsWithReceipt: 0 };
  for (const { asset, receipts } of items) {
    const figures = scheduleFigures(asset);
    totals.grossCents += figures.grossCents;
    totals.gstCreditCents += figures.gstCreditCents;
    totals.basisCents += figures.basisCents;
    totals.receiptFiles += receipts.length;
    if (receipts.length > 0) totals.itemsWithReceipt += 1;
  }
  return totals;
}

/**
 * The accountant schedule as a spreadsheet: one row per item, oldest purchase first, then a summary block and
 * the disclaimer. Amounts are plain numbers with two decimals so Excel, Sheets and Numbers treat them as numbers.
 */
export function buildAccountantScheduleCsv(items: readonly ScheduleItem[]): string {
  const sorted = [...items].sort(
    (a, b) => a.asset.purchaseDate.localeCompare(b.asset.purchaseDate) || a.asset.name.localeCompare(b.asset.name)
  );
  const rows: CsvCell[][] = sorted.map(({ asset, receipts }) => {
    const figures = scheduleFigures(asset);
    return [
      ddmmyyyy(asset.purchaseDate),
      asset.modelNumber ? `${asset.name} - ${asset.modelNumber}` : asset.name,
      CATEGORY_LABELS[asset.category],
      asset.serialNumber,
      asset.store,
      money(figures.grossCents),
      money(figures.gstCents),
      figures.usePct,
      money(figures.gstCreditCents),
      money(figures.basisCents),
      figures.classification,
      receiptReference(receipts),
    ];
  });
  const totals = scheduleTotals(sorted);
  return toCsv([
    SCHEDULE_HEADER,
    ...rows,
    [],
    ['SUMMARY'],
    ['Total Spend (AUD, gross)', money(totals.grossCents)],
    ['Total Claimable GST', money(totals.gstCreditCents)],
    ['Total Deductible Base', money(totals.basisCents)],
    ['Count of Receipts on file', totals.receiptFiles],
    ['Items with a receipt', `${totals.itemsWithReceipt} of ${sorted.length}`],
    [],
    [SCHEDULE_DISCLAIMER],
  ]);
}
