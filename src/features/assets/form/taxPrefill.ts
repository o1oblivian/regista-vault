import {
  extractedTaxIsUsable,
  formatTaxRate,
  parseTaxRate,
  rateFromAmounts,
  resolvedTaxRate,
  taxPresetFor,
  type TaxRateOverrides,
} from '@/domain/tax/taxPresets';
import { parseMoneyInput } from '@/lib/money';

import { formTaxCode } from './fieldInfo';
import type { AssetFormValues, PriceTaxMode } from './formValues';

function modeFor(values: AssetFormValues, inclusive: boolean): PriceTaxMode {
  if (values.priceTax === 'included' || values.priceTax === 'extra' || values.priceTax === 'hidden') return values.priceTax;
  return inclusive ? 'included' : 'extra';
}

/**
 * Fills the tax country default onto a form that has not chosen one yet.
 * A receipt tax is kept when it is a real tax amount. Otherwise the country rate fills the amount.
 */
export function taxPrefillPatch(values: AssetFormValues, overrides: TaxRateOverrides): Partial<AssetFormValues> | null {
  const code = formTaxCode(values.currency, values.taxRegion);
  const preset = taxPresetFor(code);
  const rate = parseTaxRate(values.taxRate) ?? resolvedTaxRate(code, overrides);
  const mode = modeFor(values, preset.inclusive);
  const price = parseMoneyInput(values.purchasePrice);
  const gst = values.gstPaid.trim() === '' ? null : parseMoneyInput(values.gstPaid);
  const inclusive = mode !== 'extra';

  if (gst !== null && price !== null && extractedTaxIsUsable(price, gst, inclusive)) {
    const derived = rateFromAmounts(price, gst, inclusive);
    const patch: Partial<AssetFormValues> = {};
    if (values.priceTax === '') patch.priceTax = mode;
    if (values.taxRate.trim() === '') patch.taxRate = formatTaxRate(derived ?? rate);
    return Object.keys(patch).length > 0 ? patch : null;
  }

  const patch: Partial<AssetFormValues> = {};
  if (values.taxRate.trim() === '') patch.taxRate = formatTaxRate(rate);
  if (values.priceTax === '') patch.priceTax = mode;
  // Replace a tax figure only when it is still blank, or when a receipt amount is not a real tax and the
  // rate has not been shown yet. Once the rate is on screen, a typed amount is left alone.
  const replaceGst =
    mode !== 'hidden' &&
    price !== null &&
    price > 0 &&
    (gst === null || (values.taxRate.trim() === '' && !extractedTaxIsUsable(price, gst, inclusive)));
  if (replaceGst) {
    const figures = suggestedFrom(values.purchasePrice, rate, mode === 'included');
    if (figures !== null && figures !== values.gstPaid) patch.gstPaid = figures;
  }
  return Object.keys(patch).length > 0 ? patch : null;
}

function suggestedFrom(priceText: string, rate: number, inclusive: boolean): string | null {
  const price = Number(priceText.replace(/,/g, '').trim());
  if (!Number.isFinite(price) || price <= 0) return null;
  const fraction = rate / 100;
  const tax = inclusive ? (price * fraction) / (1 + fraction) : price * fraction;
  return (Math.round(tax * 100) / 100).toFixed(2);
}
