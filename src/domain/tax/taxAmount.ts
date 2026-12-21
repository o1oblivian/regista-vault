import { parseTaxRate, resolvedTaxRate, taxFigures, taxPresetFor, type TaxRateOverrides } from './taxPresets';

/**
 * The usual rate printed on a receipt for this currency, as a fraction of the price.
 * A saved Settings default wins over the country preset.
 */
export function standardTaxRate(regionCode: string, overrides: TaxRateOverrides = {}): number | null {
  const preset = taxPresetFor(regionCode);
  if (preset.currency === '' && preset.country === '') return resolvedTaxRate(regionCode, overrides) / 100;
  return resolvedTaxRate(regionCode, overrides) / 100;
}

/**
 * The rate to recalculate with. A blank field uses the country default. A half-typed rate returns null so the
 * tax amount is left alone until the number is valid.
 */
export function suggestionRate(rateText: string, regionCode: string, overrides: TaxRateOverrides = {}): number | null {
  if (rateText.trim() === '') return resolvedTaxRate(regionCode, overrides);
  return parseTaxRate(rateText);
}

/**
 * The tax amount to put in the field when the price, the rate, or the included / on top choice changes.
 * Included takes the tax out of the price (AUD $110 is $10). On top adds it (AUD $100 is $10).
 * Returns '' when the price is empty or not a number. Returns null until a mode is chosen.
 */
export function suggestedTaxAmount(
  priceText: string,
  mode: 'included' | 'extra' | 'hidden' | '',
  regionCode: string,
  ratePercent?: number,
  overrides: TaxRateOverrides = {},
): string | null {
  if (mode !== 'included' && mode !== 'extra') return null;
  const rate = ratePercent ?? resolvedTaxRate(regionCode, overrides);
  const figures = taxFigures(priceText, rate, mode === 'included');
  if (figures) return figures.taxAmount;
  const price = Number(priceText.replace(/,/g, '').trim());
  if (!Number.isFinite(price) || price <= 0) return '';
  return '';
}
