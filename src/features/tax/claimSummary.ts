import { PACK_CLASSES, RECORD_CLASS_LABELS, isPackClass, type PackClass } from '@/domain/records/recordClass';
import { itemTaxRegion, regionLabel, taxTitle, type TaxRegion } from '@/domain/tax/taxRegions';
import { PACK_DISCLAIMER } from '@/features/records/disclaimers';
import type { RecordScope } from '@/features/records/recordScope';
import { toCsv, type CsvCell } from '@/lib/csv';
import type { Asset } from '@/types/asset';

import { businessUseOf, isClaimable, taxAmountOf } from './taxStatus';

/** One claimable item, with the figures worked from what the owner entered. Nothing here is a ruling on a claim. */
export interface ClaimLine {
  asset: Asset;
  region: TaxRegion;
  /** The currency the item was bought in. Amounts are never converted, so a group never mixes currencies. */
  currency: string;
  paid: number;
  /** The owner's share of business or school use, from 1 to 100. */
  businessUse: number;
  /** The price paid times the share of use. */
  claimableSpend: number;
  /** The tax printed on the receipt, when the owner entered it. */
  taxAmount?: number;
  /** That tax times the share of use. */
  claimableTax?: number;
  hasReceipt: boolean;
}

/** Every claimable item for one country's tax in one currency. */
export interface ClaimGroup {
  key: string;
  region: TaxRegion;
  currency: string;
  lines: ClaimLine[];
  totalPaid: number;
  claimableSpend: number;
  taxRecorded: number;
  claimableTax: number;
  /** Items with no tax amount entered, so the owner can see what a total is missing. */
  withoutTax: number;
  withoutReceipt: number;
}

export interface ClaimSummary {
  groups: ClaimGroup[];
  /** Items marked claimable across every group. */
  itemCount: number;
  /** Items filed as Work or School / Kids that are not marked claimable, so a total that looks short is explained. */
  unmarked: Record<PackClass, number>;
}

const round2 = (value: number): number => Math.round(value * 100) / 100;

function lineFor(asset: Asset, hasReceipt: boolean): ClaimLine {
  const region = itemTaxRegion(asset);
  const paid = asset.originalPrice ?? asset.purchasePrice;
  const businessUse = businessUseOf(asset);
  const taxAmount = taxAmountOf(asset);
  return {
    asset,
    region,
    currency: asset.originalCurrency ?? asset.currency,
    paid,
    businessUse,
    claimableSpend: round2((paid * businessUse) / 100),
    ...(taxAmount === undefined ? {} : { taxAmount, claimableTax: round2((taxAmount * businessUse) / 100) }),
    hasReceipt,
  };
}

/**
 * Groups the items the owner marked claimable by the country whose tax applies and the currency they were paid in,
 * so each total is in one currency and nothing is converted. Totals add up what the owner entered and apply their
 * own business-use share. They are a convenience for a spreadsheet, not an assessment of any claim.
 */
export function buildClaimSummary(assets: readonly Asset[], receiptAssetIds: ReadonlySet<string>): ClaimSummary {
  const groups = new Map<string, ClaimGroup>();
  let itemCount = 0;
  const unmarked: Record<PackClass, number> = { work: 0, school: 0 };
  for (const asset of assets) {
    if (!isClaimable(asset)) {
      if (isPackClass(asset.recordClass)) unmarked[asset.recordClass] += 1;
      continue;
    }
    itemCount += 1;
    const line = lineFor(asset, receiptAssetIds.has(asset.id));
    const key = `${line.region.code}|${line.currency}`;
    let group = groups.get(key);
    if (!group) {
      group = {
        key,
        region: line.region,
        currency: line.currency,
        lines: [],
        totalPaid: 0,
        claimableSpend: 0,
        taxRecorded: 0,
        claimableTax: 0,
        withoutTax: 0,
        withoutReceipt: 0,
      };
      groups.set(key, group);
    }
    group.lines.push(line);
    group.totalPaid += line.paid;
    group.claimableSpend += line.claimableSpend;
    if (line.taxAmount === undefined) group.withoutTax += 1;
    else {
      group.taxRecorded += line.taxAmount;
      group.claimableTax += line.claimableTax ?? 0;
    }
    if (!line.hasReceipt) group.withoutReceipt += 1;
  }

  const ordered = [...groups.values()]
    .map((group) => ({
      ...group,
      lines: [...group.lines].sort(
        (a, b) => a.asset.purchaseDate.localeCompare(b.asset.purchaseDate) || a.asset.name.localeCompare(b.asset.name)
      ),
      totalPaid: round2(group.totalPaid),
      claimableSpend: round2(group.claimableSpend),
      taxRecorded: round2(group.taxRecorded),
      claimableTax: round2(group.claimableTax),
    }))
    .sort((a, b) => a.region.country.localeCompare(b.region.country) || a.currency.localeCompare(b.currency));
  return { groups: ordered, itemCount, unmarked };
}

/**
 * The note under the totals that explains why they may look short: items filed as Work or School / Kids (the
 * ones in the chosen scope) that the owner has not marked claimable. '' when there are none.
 */
export function unmarkedNote(unmarked: Record<PackClass, number>, scope: RecordScope): string {
  const inScope: readonly PackClass[] = scope === 'all' ? PACK_CLASSES : [scope];
  const classes = inScope.filter((recordClass) => unmarked[recordClass] > 0);
  const count = classes.reduce((sum, recordClass) => sum + unmarked[recordClass], 0);
  if (count === 0) return '';
  const files = classes.map((recordClass) => RECORD_CLASS_LABELS[recordClass]).join(' or ');
  return `${count} ${count === 1 ? 'item is' : 'items are'} filed as ${files} but not marked claimable, so ${
    count === 1 ? 'it is' : 'they are'
  } not counted here.`;
}

const MODE_LABELS = { included: 'Included in price', extra: 'On top of price', hidden: 'Not shown' } as const;

const ITEM_HEADER: readonly string[] = [
  'Country',
  'Tax',
  'Currency',
  'Item',
  'Brand',
  'Model',
  'Serial number',
  'Purchase date',
  'Purchased from',
  'Filed as',
  'Price paid',
  'Tax on receipt',
  'Tax amount',
  'Use % (owner-recorded)',
  'Claimable amount',
  'Claimable tax',
  'Receipt on file',
];

const TOTALS_HEADER: readonly string[] = [
  'Country',
  'Tax',
  'Currency',
  'Items',
  'Price paid',
  'Claimable amount',
  'Tax recorded',
  'Claimable tax',
  'Items without a tax amount',
  'Items without a receipt',
];

/**
 * The claimable items as a spreadsheet: one row per item, then totals by country and currency, then the standing
 * disclaimer. Amounts are plain numbers in the currency named on the row, and dates are ISO. `period` says which
 * purchase dates the file covers when it was narrowed to one tax year.
 */
export function buildTaxSummaryCsv(summary: ClaimSummary, generatedOn: string, period?: string): string {
  const itemRows: CsvCell[][] = summary.groups.flatMap((group) =>
    group.lines.map((line): CsvCell[] => [
      group.region.country || 'Other',
      taxTitle(group.region.name),
      group.currency,
      line.asset.name,
      line.asset.brand,
      line.asset.modelNumber,
      line.asset.serialNumber,
      line.asset.purchaseDate,
      line.asset.store,
      line.asset.recordClass ? RECORD_CLASS_LABELS[line.asset.recordClass] : '',
      line.paid,
      line.asset.priceTax ? MODE_LABELS[line.asset.priceTax] : '',
      line.taxAmount,
      line.businessUse,
      line.claimableSpend,
      line.claimableTax,
      line.hasReceipt ? 'Yes' : 'No',
    ])
  );
  const totalRows: CsvCell[][] = summary.groups.map((group) => [
    group.region.country || 'Other',
    taxTitle(group.region.name),
    group.currency,
    group.lines.length,
    group.totalPaid,
    group.claimableSpend,
    group.taxRecorded,
    group.claimableTax,
    group.withoutTax,
    group.withoutReceipt,
  ]);
  return toCsv([
    ['Regista tax deductible / claimable summary', `Generated ${generatedOn}`, ...(period ? [`Items bought ${period}`] : [])],
    [],
    ITEM_HEADER,
    ...itemRows,
    [],
    ['Totals by country and currency'],
    TOTALS_HEADER,
    ...totalRows,
    [],
    [PACK_DISCLAIMER],
  ]);
}

/** "Australia · GST · AUD" for a group heading. */
export function groupHeading(group: Pick<ClaimGroup, 'region' | 'currency'>): string {
  return `${regionLabel(group.region)} · ${group.currency}`;
}
