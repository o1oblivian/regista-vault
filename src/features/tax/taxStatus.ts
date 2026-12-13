import { shareNoun } from '@/domain/records/recordClass';
import { itemTaxRegion, taxTitle } from '@/domain/tax/taxRegions';
import { formatMoney } from '@/lib/money';
import type { Asset } from '@/types/asset';

type TaxFields = Pick<Asset, 'taxRegion' | 'originalCurrency' | 'currency' | 'gstPaid' | 'priceTax' | 'taxClaimable' | 'workUsePct'>;

/** The tax amount as printed, in the currency the item was bought in. Absent when none was entered. */
export function taxAmountOf(asset: Pick<Asset, 'gstPaid'>): number | undefined {
  return asset.gstPaid !== undefined && asset.gstPaid > 0 ? asset.gstPaid : undefined;
}

/** The share of business or school use for a claimable item. 100 when none was recorded. */
export function businessUseOf(asset: Pick<Asset, 'workUsePct'>): number {
  return asset.workUsePct ?? 100;
}

/** Whether the owner marked the item as one they intend to claim. */
export function isClaimable(asset: Pick<Asset, 'taxClaimable'>): boolean {
  return asset.taxClaimable === true;
}

/**
 * What the owner recorded about tax on the receipt, in words: "GST AUD 12.50 · included", "VAT on top", or '' when
 * they recorded nothing. A blank is normal and never an error.
 */
export function taxLine(asset: TaxFields): string {
  const region = itemTaxRegion(asset);
  const name = taxTitle(region.name);
  const currency = asset.originalCurrency ?? asset.currency;
  const amount = taxAmountOf(asset);
  const mode = asset.priceTax === 'included' ? 'included' : asset.priceTax === 'extra' ? 'on top' : asset.priceTax === 'hidden' ? 'not shown' : '';
  const parts = [
    amount !== undefined ? `${name} ${formatMoney(amount, currency, true)}` : mode !== '' ? name : '',
    mode,
  ].filter((part) => part !== '');
  return parts.join(' · ');
}

/** "Claimable · 70% business use" (or "school use" for a School / Kids item), or '' when the owner has not marked the item. */
export function claimLine(asset: Pick<Asset, 'taxClaimable' | 'workUsePct' | 'recordClass'>): string {
  if (!isClaimable(asset)) return '';
  return `Claimable · ${businessUseOf(asset)}% ${shareNoun(asset.recordClass)}`;
}

/** One line for a list row: the claim mark and the tax. '' when nothing was recorded. */
export function taxSummaryLine(asset: TaxFields): string {
  return [claimLine(asset), taxLine(asset)].filter((part) => part !== '').join(' · ');
}
