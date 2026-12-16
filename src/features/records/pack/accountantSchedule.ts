import { CATEGORY_LABELS } from '@/domain/assets/categories';
import { WORK_SPEC, workSpec } from '@/domain/assets/workRecord';
import { workUseOf } from '@/domain/records/recordClass';
import { toCsv, type CsvCell } from '@/lib/csv';
import type { Asset } from '@/types/asset';

/**
 * The purchase cost, net of GST, below which an item is labelled "Instant Asset Write-Off Eligible" in the
 * schedule. This is a plain threshold test on the figures entered. The real rule depends on the business and
 * the financial year, so it is one named constant to be checked and updated, never buried in a formula.
 */
export const INSTANT_WRITE_OFF_THRESHOLD_AUD = 20_000;

export const ELIGIBLE_LABEL = 'Instant Asset Write-Off Eligible';
export const DEPRECIATION_LABEL = 'Capital Depreciation Asset';
/**
 * The write-off threshold test is for business assets, so a School / Kids item is not run through it. The cell
 * says so instead of showing a label that would be wrong for a family record.
 */
export const NOT_ASSESSED_LABEL = 'Not assessed (school / family record)';

export const SCHEDULE_DISCLAIMER =
  'IMPORTANT: These figures are calculated by Regista from the prices, work-use percentages, GST amounts and receipts entered by the owner. GST is the amount entered on the item, or total price / 11 when none was entered. Regista does not provide tax advice and has not determined that any amount can be claimed. GST credits apply only to GST-registered businesses. The write-off label is a threshold test against a net cost of AUD ' +
  `${INSTANT_WRITE_OFF_THRESHOLD_AUD.toLocaleString('en-AU')}; the correct rule depends on your business and financial year. Confirm every figure and classification with a registered tax agent before lodging.`;

export const SCHEDULE_HEADER: readonly string[] = [
  'Date of Purchase (DD/MM/YYYY)',
  'Asset Description & Model',
  'Category',
  'Serial Number',
  'Store / Supplier',
  'Total Purchase Price AUD (Gross)',
  'GST Paid (entered, or Total Price / 11 when blank)',
  'Business / Sole Trader / School Use %',
  'Claimable GST Credit (GST Paid * Use %)',
  'Net Depreciable Basis / Tax Deduction ((Total Price - GST Paid) * Use %)',
  'Tax Classification',
  'Receipt / Invoice File Reference',
  'Australian Financial Year (1 Jul - 30 Jun)',
  'Net Purchase Price ex GST (Total Price - GST Paid)',
  'Last Service / Calibration (DD/MM/YYYY)',
  'Next Service / Calibration Due (DD/MM/YYYY)',
  'Effective Life (years) - for your accountant to complete',
  'Depreciation Method - for your accountant to complete',
  'Asset tag',
  'Assigned to',
  'Supplier ABN',
  'Invoice number',
];

/** `2026-03-14` is in the 2025-26 Australian financial year; `2026-07-01` starts 2026-27. Non-dates pass through. */
export function financialYear(iso: string): string {
  const match = /^(\d{4})-(\d{2})-\d{2}$/.exec(iso);
  if (!match) return iso;
  const year = Number(match[1]);
  const start = Number(match[2]) >= 7 ? year : year - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, '0')}`;
}

/** A receipt file on record, with its name and the SHA-256 of its bytes (null when the file is missing or cannot be read). */
export interface ScheduleReceipt {
  fileName: string;
  sha256: string | null;
}

export interface ScheduleItem {
  asset: Asset;
  receipts: readonly ScheduleReceipt[];
  /** ISO date of the latest completed service or calibration, when the item has any. */
  lastServiceDate?: string;
}

/** Every figure for one row, in whole cents, so nothing drifts through floating point. */
export interface ScheduleFigures {
  grossCents: number;
  gstCents: number;
  /** Cost with the tax taken out, in cents. When the tax is on top, this is the price as entered. */
  exGstCents: number;
  usePct: number;
  gstCreditCents: number;
  basisCents: number;
  classification: string;
}

export function scheduleFigures(
  asset: Pick<Asset, 'purchasePrice' | 'originalPrice' | 'workUsePct' | 'gstPaid' | 'recordClass' | 'priceTax'>
): ScheduleFigures {
  const grossCents = Math.round((asset.originalPrice ?? asset.purchasePrice) * 100);
  const recorded = asset.gstPaid === undefined ? null : Math.round(asset.gstPaid * 100);
  let gstCents: number;
  let exGstCents: number;
  if (asset.priceTax === 'hidden') {
    gstCents = 0;
    exGstCents = grossCents;
  } else if (asset.priceTax === 'extra') {
    // The price is already ex-tax. The tax sits on top and is not taken out of the cost again.
    gstCents = Math.max(0, recorded ?? 0);
    exGstCents = grossCents;
  } else {
    const estimated = Math.round(grossCents / 11);
    gstCents = Math.min(grossCents, Math.max(0, recorded ?? estimated));
    exGstCents = grossCents - gstCents;
  }
  const usePct = workUseOf(asset);
  return {
    grossCents,
    gstCents,
    exGstCents,
    usePct,
    gstCreditCents: Math.round((gstCents * usePct) / 100),
    basisCents: Math.round((exGstCents * usePct) / 100),
    classification:
      asset.recordClass === 'school'
        ? NOT_ASSESSED_LABEL
        : exGstCents < INSTANT_WRITE_OFF_THRESHOLD_AUD * 100
          ? ELIGIBLE_LABEL
          : DEPRECIATION_LABEL,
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
  return receipts
    .map((receipt) =>
      receipt.sha256 === null
        ? `${receipt.fileName} (file missing from the device, not included)`
        : `${receipt.fileName} (SHA-256 ${receipt.sha256})`
    )
    .join('; ');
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
    // Only files that could be read count as on file.
    const readable = receipts.filter((receipt) => receipt.sha256 !== null).length;
    totals.receiptFiles += readable;
    if (readable > 0) totals.itemsWithReceipt += 1;
  }
  return totals;
}

/**
 * The accountant schedule as a spreadsheet: one row per item, oldest purchase first, then a summary block and
 * the disclaimer. Amounts are plain numbers with two decimals so Excel, Sheets and Numbers treat them as numbers.
 */
export function buildAccountantScheduleCsv(items: readonly ScheduleItem[], businessName = ''): string {
  const sorted = [...items].sort(
    (a, b) => a.asset.purchaseDate.localeCompare(b.asset.purchaseDate) || a.asset.name.localeCompare(b.asset.name)
  );
  const rows: CsvCell[][] = sorted.map(({ asset, receipts, lastServiceDate }) => {
    const figures = scheduleFigures(asset);
    const ownerStatus = asset.recordClass === 'work' ? workSpec(asset.specs, WORK_SPEC.depreciation) : '';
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
      ownerStatus || figures.classification,
      receiptReference(receipts),
      financialYear(asset.purchaseDate),
      money(figures.exGstCents),
      lastServiceDate ? ddmmyyyy(lastServiceDate) : '',
      asset.nextServiceDate ? ddmmyyyy(asset.nextServiceDate) : '',
      '',
      '',
      workSpec(asset.specs, WORK_SPEC.assetTag),
      workSpec(asset.specs, WORK_SPEC.assigned),
      workSpec(asset.specs, WORK_SPEC.abn),
      workSpec(asset.specs, WORK_SPEC.invoice),
    ];
  });
  const totals = scheduleTotals(sorted);
  return toCsv([
    SCHEDULE_HEADER,
    ...rows,
    [],
    ...(businessName.trim() !== '' ? [['Business name', businessName.trim()] as CsvCell[]] : []),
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
