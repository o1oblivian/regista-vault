import { CURRENCY_OPTIONS } from '@/lib/money';

/**
 * What a country calls the tax on a purchase, and how a receipt usually shows it. A region is chosen by currency
 * code, the same key Settings uses for the owner's country. The names are labels only: Regista records what the
 * owner enters and never works out, checks or rules on a tax amount or a claim.
 */
export type TaxKind = 'gst' | 'vat' | 'sales' | 'consumption' | 'none';

export interface TaxRegion {
  /** The currency code that stands for this country in Settings, and the key an item's tax region is stored under. */
  code: string;
  country: string;
  /** How it reads in a sentence: "GST", "VAT", "sales tax". */
  name: string;
  kind: TaxKind;
}

const REGIONS: readonly TaxRegion[] = [
  { code: 'AUD', country: 'Australia', name: 'GST', kind: 'gst' },
  { code: 'NZD', country: 'New Zealand', name: 'GST', kind: 'gst' },
  { code: 'USD', country: 'United States', name: 'sales tax', kind: 'sales' },
  { code: 'CAD', country: 'Canada', name: 'GST/HST', kind: 'gst' },
  { code: 'GBP', country: 'United Kingdom', name: 'VAT', kind: 'vat' },
  { code: 'EUR', country: 'Eurozone', name: 'VAT', kind: 'vat' },
  { code: 'CHF', country: 'Switzerland', name: 'VAT', kind: 'vat' },
  { code: 'INR', country: 'India', name: 'GST', kind: 'gst' },
  { code: 'SGD', country: 'Singapore', name: 'GST', kind: 'gst' },
  { code: 'HKD', country: 'Hong Kong', name: 'tax', kind: 'none' },
  { code: 'JPY', country: 'Japan', name: 'consumption tax', kind: 'consumption' },
  { code: 'AED', country: 'United Arab Emirates', name: 'VAT', kind: 'vat' },
  { code: 'ZAR', country: 'South Africa', name: 'VAT', kind: 'vat' },
  { code: 'CNY', country: 'China', name: 'VAT', kind: 'vat' },
  { code: 'KRW', country: 'South Korea', name: 'VAT', kind: 'vat' },
  { code: 'TWD', country: 'Taiwan', name: 'VAT', kind: 'vat' },
  { code: 'THB', country: 'Thailand', name: 'VAT', kind: 'vat' },
  { code: 'MYR', country: 'Malaysia', name: 'SST', kind: 'sales' },
  { code: 'IDR', country: 'Indonesia', name: 'PPN', kind: 'vat' },
  { code: 'PHP', country: 'Philippines', name: 'VAT', kind: 'vat' },
  { code: 'VND', country: 'Vietnam', name: 'VAT', kind: 'vat' },
  { code: 'BRL', country: 'Brazil', name: 'IVA', kind: 'vat' },
  { code: 'MXN', country: 'Mexico', name: 'IVA', kind: 'vat' },
  { code: 'ARS', country: 'Argentina', name: 'IVA', kind: 'vat' },
  { code: 'CLP', country: 'Chile', name: 'IVA', kind: 'vat' },
  { code: 'COP', country: 'Colombia', name: 'IVA', kind: 'vat' },
  { code: 'PEN', country: 'Peru', name: 'IGV', kind: 'vat' },
  { code: 'SAR', country: 'Saudi Arabia', name: 'VAT', kind: 'vat' },
  { code: 'QAR', country: 'Qatar', name: 'tax', kind: 'none' },
  { code: 'KWD', country: 'Kuwait', name: 'tax', kind: 'none' },
  { code: 'TRY', country: 'Türkiye', name: 'KDV', kind: 'vat' },
  { code: 'ILS', country: 'Israel', name: 'VAT', kind: 'vat' },
  { code: 'PLN', country: 'Poland', name: 'VAT', kind: 'vat' },
  { code: 'CZK', country: 'Czechia', name: 'VAT', kind: 'vat' },
  { code: 'HUF', country: 'Hungary', name: 'VAT', kind: 'vat' },
  { code: 'RON', country: 'Romania', name: 'VAT', kind: 'vat' },
  { code: 'SEK', country: 'Sweden', name: 'VAT', kind: 'vat' },
  { code: 'NOK', country: 'Norway', name: 'VAT', kind: 'vat' },
  { code: 'DKK', country: 'Denmark', name: 'VAT', kind: 'vat' },
  { code: 'NGN', country: 'Nigeria', name: 'VAT', kind: 'vat' },
  { code: 'KES', country: 'Kenya', name: 'VAT', kind: 'vat' },
  { code: 'EGP', country: 'Egypt', name: 'VAT', kind: 'vat' },
];

/** Used for a currency Regista has no region for: the word "tax" and no country. */
const GENERIC: TaxRegion = { code: '', country: '', name: 'tax', kind: 'none' };

/** Every region, in the order the currencies are listed in Settings. */
export const TAX_REGIONS: readonly TaxRegion[] = CURRENCY_OPTIONS.map(
  (option) => REGIONS.find((region) => region.code === option.code) ?? { ...GENERIC, code: option.code, country: option.country }
);

export function isTaxRegionCode(code: string | undefined): code is string {
  return code !== undefined && TAX_REGIONS.some((region) => region.code === code);
}

/** The region for a currency code. An unknown code gives the generic "tax", so a form never breaks on one. */
export function taxRegionFor(code: string | undefined): TaxRegion {
  return TAX_REGIONS.find((region) => region.code === code) ?? GENERIC;
}

/**
 * The region an item is taxed in. The owner's choice for that item wins. Otherwise it follows the currency the
 * item was bought in, which is the country they selected in Settings unless they bought it in another currency.
 */
export function itemTaxRegion(item: { taxRegion?: string; originalCurrency?: string; currency: string }): TaxRegion {
  if (isTaxRegionCode(item.taxRegion)) return taxRegionFor(item.taxRegion);
  return taxRegionFor(item.originalCurrency ?? item.currency);
}

/** The name at the start of a title: "GST" stays, "sales tax" becomes "Sales tax". */
export function taxTitle(name: string): string {
  return name.charAt(0).toUpperCase() + name.slice(1);
}

/** "Australia · GST", or just the name when the region has no country. */
export function regionLabel(region: TaxRegion): string {
  return region.country === '' ? taxTitle(region.name) : `${region.country} · ${taxTitle(region.name)}`;
}

/** One sentence on what the tax is and how a business usually deals with it. A note to read, not advice. */
export function taxBlurb(region: TaxRegion): string {
  const name = region.name;
  switch (region.kind) {
    case 'gst':
    case 'vat':
    case 'consumption':
      return `${taxTitle(name)} is usually part of the price on a receipt. A business registered for it can often claim back the ${name} on business purchases, and the cost of an item used for work may also be deductible.`;
    case 'sales':
      return 'Sales tax is added at the till and is usually part of what a business purchase costs. An item bought for work may be a deductible business expense or asset, and some states also charge use tax on purchases made elsewhere.';
    case 'none':
      return region.country === ''
        ? 'Any tax printed on the receipt can go here. An item used for work may be a deductible business expense.'
        : `${region.country} has no general sales tax, VAT or GST. Use the amount only if a receipt prints a tax or levy. An item used for work may still be a deductible business expense.`;
  }
}
