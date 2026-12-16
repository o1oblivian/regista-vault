/**
 * The usual rate printed on a receipt for this currency, as a fraction of the price. Null where the rate
 * depends on the state, or there is no general tax, so a typed amount is left alone.
 * Australia GST is 10%. These are starting figures for the amount field, not a ruling.
 */
const STANDARD_RATES: Readonly<Record<string, number>> = {
  AUD: 0.1,
  NZD: 0.15,
  GBP: 0.2,
  EUR: 0.2,
  CAD: 0.05,
  SGD: 0.09,
  INR: 0.18,
  CHF: 0.081,
  ZAR: 0.15,
  AED: 0.05,
  JPY: 0.1,
};

export function standardTaxRate(regionCode: string): number | null {
  return STANDARD_RATES[regionCode] ?? null;
}

/**
 * The tax amount to put in the field when the price or the included / on top choice changes.
 * Included takes the tax out of the price (AUD $110 is $10). On top adds it (AUD $100 is $10).
 * Returns null when this currency has no usual rate, so a typed sales-tax figure is not overwritten.
 * Returns '' when the price is empty or not a number.
 */
export function suggestedTaxAmount(
  priceText: string,
  mode: 'included' | 'extra' | 'hidden' | '',
  regionCode: string,
): string | null {
  if (mode !== 'included' && mode !== 'extra') return null;
  const rate = standardTaxRate(regionCode);
  if (rate === null) return null;
  const price = Number(priceText.replace(/,/g, '').trim());
  if (!Number.isFinite(price) || price <= 0) return '';
  const amount = mode === 'included' ? (price * rate) / (1 + rate) : price * rate;
  return (Math.round(amount * 100) / 100).toFixed(2);
}
