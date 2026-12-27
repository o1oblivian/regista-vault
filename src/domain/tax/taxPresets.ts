/**
 * Default tax for a country. The rate is a percent, so 10 means 10% and 8.25 means 8.25%.
 * Inclusive means the usual receipt price already contains the tax.
 */
export interface TaxPreset {
  /** ISO country code, or the currency code when the region is a currency group such as EUR. */
  country: string;
  currency: string;
  label: string;
  rate: number;
  inclusive: boolean;
}

const PRESETS: readonly TaxPreset[] = [
  { country: 'AU', currency: 'AUD', label: 'GST', rate: 10, inclusive: true },
  { country: 'NZ', currency: 'NZD', label: 'GST', rate: 15, inclusive: true },
  { country: 'SG', currency: 'SGD', label: 'GST', rate: 9, inclusive: true },
  { country: 'GB', currency: 'GBP', label: 'VAT', rate: 20, inclusive: true },
  { country: 'JP', currency: 'JPY', label: 'Consumption Tax', rate: 10, inclusive: true },
  { country: 'CA', currency: 'CAD', label: 'GST/HST', rate: 5, inclusive: false },
  { country: 'EU', currency: 'EUR', label: 'VAT', rate: 20, inclusive: true },
  { country: 'US', currency: 'USD', label: 'Sales Tax', rate: 0, inclusive: false },
  // Kept so countries Regista already offers do not fall through to a zero rate.
  { country: 'IN', currency: 'INR', label: 'GST', rate: 18, inclusive: true },
  { country: 'CH', currency: 'CHF', label: 'VAT', rate: 8.1, inclusive: true },
  { country: 'ZA', currency: 'ZAR', label: 'VAT', rate: 15, inclusive: true },
  { country: 'AE', currency: 'AED', label: 'VAT', rate: 5, inclusive: true },
  { country: 'CN', currency: 'CNY', label: 'VAT', rate: 13, inclusive: true },
  { country: 'KR', currency: 'KRW', label: 'VAT', rate: 10, inclusive: true },
  { country: 'TW', currency: 'TWD', label: 'VAT', rate: 5, inclusive: true },
  { country: 'TH', currency: 'THB', label: 'VAT', rate: 7, inclusive: true },
  { country: 'MY', currency: 'MYR', label: 'SST', rate: 6, inclusive: true },
  { country: 'ID', currency: 'IDR', label: 'PPN', rate: 11, inclusive: true },
  { country: 'PH', currency: 'PHP', label: 'VAT', rate: 12, inclusive: true },
  { country: 'VN', currency: 'VND', label: 'VAT', rate: 8, inclusive: true },
  { country: 'BR', currency: 'BRL', label: 'IVA', rate: 17, inclusive: true },
  { country: 'MX', currency: 'MXN', label: 'IVA', rate: 16, inclusive: true },
  { country: 'AR', currency: 'ARS', label: 'IVA', rate: 21, inclusive: true },
  { country: 'CL', currency: 'CLP', label: 'IVA', rate: 19, inclusive: true },
  { country: 'CO', currency: 'COP', label: 'IVA', rate: 19, inclusive: true },
  { country: 'PE', currency: 'PEN', label: 'IGV', rate: 18, inclusive: true },
  { country: 'SA', currency: 'SAR', label: 'VAT', rate: 15, inclusive: true },
  { country: 'QA', currency: 'QAR', label: 'Tax', rate: 0, inclusive: true },
  { country: 'KW', currency: 'KWD', label: 'Tax', rate: 0, inclusive: true },
  { country: 'TR', currency: 'TRY', label: 'KDV', rate: 20, inclusive: true },
  { country: 'IL', currency: 'ILS', label: 'VAT', rate: 17, inclusive: true },
  { country: 'PL', currency: 'PLN', label: 'VAT', rate: 23, inclusive: true },
  { country: 'CZ', currency: 'CZK', label: 'VAT', rate: 21, inclusive: true },
  { country: 'HU', currency: 'HUF', label: 'VAT', rate: 27, inclusive: true },
  { country: 'RO', currency: 'RON', label: 'VAT', rate: 19, inclusive: true },
  { country: 'SE', currency: 'SEK', label: 'VAT', rate: 25, inclusive: true },
  { country: 'NO', currency: 'NOK', label: 'VAT', rate: 25, inclusive: true },
  { country: 'DK', currency: 'DKK', label: 'VAT', rate: 25, inclusive: true },
  { country: 'NG', currency: 'NGN', label: 'VAT', rate: 7.5, inclusive: true },
  { country: 'KE', currency: 'KES', label: 'VAT', rate: 16, inclusive: true },
  { country: 'EG', currency: 'EGP', label: 'VAT', rate: 14, inclusive: true },
];

const FALLBACK: TaxPreset = { country: '', currency: '', label: 'Tax', rate: 0, inclusive: true };

/** Country code, then currency. An unknown code uses the generic tax preset. */
export function taxPresetFor(code: string | undefined): TaxPreset {
  const key = (code ?? '').trim().toUpperCase();
  if (key === '') return FALLBACK;
  return PRESETS.find((preset) => preset.country === key || preset.currency === key) ?? FALLBACK;
}

export function formatTaxRate(rate: number): string {
  const rounded = Math.round(rate * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

/** A rate the owner can type: 0 to 30, with up to two decimal places. */
export function parseTaxRate(text: string): number | null {
  const trimmed = text.trim().replace(/%$/, '');
  if (!/^\d{1,2}(?:\.\d{1,2})?$/.test(trimmed) && trimmed !== '30' && trimmed !== '30.0' && trimmed !== '30.00') return null;
  const rate = Number(trimmed);
  if (!Number.isFinite(rate) || rate < 0 || rate > 30) return null;
  return Math.round(rate * 100) / 100;
}

export type TaxRateOverrides = Readonly<Record<string, number>>;

/** The saved default for this currency, otherwise the country preset. */
export function resolvedTaxRate(code: string | undefined, overrides: TaxRateOverrides = {}): number {
  const preset = taxPresetFor(code);
  const key = preset.currency || (code ?? '').trim().toUpperCase();
  const saved = key === '' ? undefined : overrides[key];
  if (saved !== undefined && saved >= 0 && saved <= 30) return saved;
  return preset.rate;
}

function money(amount: number): string {
  return (Math.round(amount * 100) / 100).toFixed(2);
}

export interface TaxFigures {
  taxAmount: string;
  subtotal: string;
}

/**
 * Tax and the ex-tax subtotal for a typed price.
 * Inclusive takes the tax out of the price. Exclusive treats the price as the subtotal.
 */
export function taxFigures(priceText: string, ratePercent: number, inclusive: boolean): TaxFigures | null {
  const price = Number(priceText.replace(/,/g, '').trim());
  if (!Number.isFinite(price) || price <= 0) return null;
  const rate = ratePercent / 100;
  if (inclusive) {
    const tax = (price * rate) / (1 + rate);
    return { taxAmount: money(tax), subtotal: money(price - Math.round(tax * 100) / 100) };
  }
  const tax = price * rate;
  return { taxAmount: money(tax), subtotal: money(price) };
}

/** The rate implied by a price and a tax amount, or null when the figures cannot make one. */
export function rateFromAmounts(price: number, tax: number, inclusive: boolean): number | null {
  if (!(price > 0) || !(tax >= 0)) return null;
  if (inclusive) {
    const subtotal = price - tax;
    if (!(subtotal > 0)) return null;
    return Math.round((tax / subtotal) * 10000) / 100;
  }
  return Math.round((tax / price) * 10000) / 100;
}

/**
 * A receipt tax worth keeping. It has to sit inside the price, and it cannot be the ex-tax subtotal
 * wearing the tax label. A rate outside 0–30% is treated as that mix-up.
 */
export function extractedTaxIsUsable(price: number, tax: number, inclusive: boolean): boolean {
  if (!(price > 0) || !(tax >= 0) || !(tax < price)) return false;
  const rate = rateFromAmounts(price, tax, inclusive);
  return rate !== null && rate <= 30;
}
