import { specValue, withSpecValue } from '@/features/assets/categoryFields';
import { newSpecRow, type AssetFormValues } from '@/features/assets/form/formValues';
import { addMonthsIso, isValidIsoDate } from '@/lib/dates';

import type { ExtractedFields } from './parseDocumentText';

export interface AppliedExtraction {
  /** The form fields to change. Only fields that were still blank (or still the default date) are in here. */
  patch: Partial<AssetFormValues>;
  /** What the same fields held before, so one tap can put them back. */
  undo: Partial<AssetFormValues>;
  /** Plain names of what was filled in, for the notice: "store", "price", "purchase date". */
  filled: string[];
}

export interface ApplyOptions {
  today: string;
  /** What the tax on this item is called, for the "filled in" notice: GST, VAT, sales tax. Defaults to "tax". */
  taxName?: string;
}

const WARRANTY_MONTHS = [12, 24, 36, 60];

const isBlank = (text: string): boolean => text.trim() === '';

function formatPrice(price: number): string {
  return Number.isInteger(price) ? String(price) : price.toFixed(2);
}

/**
 * The warranty end date follows the purchase date: if it was the usual whole number of months after the old date,
 * it moves with the new one. A date the owner set by hand is left alone unless it would now fall before the purchase.
 */
function warrantyEndFor(values: AssetFormValues, newDate: string): string | undefined {
  if (!isValidIsoDate(values.warrantyEndDate)) return undefined;
  for (const months of WARRANTY_MONTHS) {
    if (addMonthsIso(values.purchaseDate, months) === values.warrantyEndDate) return addMonthsIso(newDate, months);
  }
  return values.warrantyEndDate < newDate ? addMonthsIso(newDate, 12) : undefined;
}

/**
 * Works out which blank fields a read can fill. Nothing the owner has typed is ever replaced: the purchase date is
 * treated as blank only while it still holds today's date, which is what a new item starts with.
 */
export function applyExtraction(values: AssetFormValues, found: ExtractedFields, options: ApplyOptions): AppliedExtraction {
  const patch: Partial<AssetFormValues> = {};
  const undo: Partial<AssetFormValues> = {};
  const filled: string[] = [];

  const set = <K extends keyof AssetFormValues>(key: K, value: AssetFormValues[K], label: string) => {
    patch[key] = value;
    undo[key] = values[key];
    if (!filled.includes(label)) filled.push(label);
  };

  if (found.itemName && isBlank(values.name)) set('name', found.itemName, 'name');
  if (found.merchant && isBlank(values.store)) set('store', found.merchant, 'store');
  if (found.price !== undefined && found.price > 0 && isBlank(values.purchasePrice)) {
    set('purchasePrice', formatPrice(found.price), 'price');
  }
  if (found.gst !== undefined && isBlank(values.gstPaid)) {
    set('gstPaid', formatPrice(found.gst), options.taxName ?? 'tax');
  }
  if (found.priceTax && values.priceTax === '') set('priceTax', found.priceTax, options.taxName ?? 'tax');
  if (found.purchaseDate && values.purchaseDate === options.today && found.purchaseDate !== values.purchaseDate) {
    set('purchaseDate', found.purchaseDate, 'purchase date');
    const warrantyEnd = warrantyEndFor(values, found.purchaseDate);
    if (warrantyEnd) set('warrantyEndDate', warrantyEnd, 'purchase date');
  }
  if (found.brand && isBlank(values.brand)) set('brand', found.brand, 'brand');
  if (found.modelNumber && isBlank(values.modelNumber)) set('modelNumber', found.modelNumber, 'model');
  if (found.serialNumber && isBlank(values.serialNumber)) set('serialNumber', found.serialNumber, 'serial number');

  // The category's own details (IMEI, size, colour, rating, date) go into the spec rows, only where still empty.
  let specs = values.specs;
  for (const fact of found.facts ?? []) {
    if (!isBlank(specValue(specs, fact.key))) continue;
    specs = withSpecValue(specs, fact.key, fact.value, newSpecRow);
    set('specs', specs, factLabel(fact.key));
  }

  return { patch, undo, filled };
}

/** How a detail is named in the "filled in" notice. */
function factLabel(key: string): string {
  return /^(?:imei|imei 2|mac address|vin)$/i.test(key) ? key : key.replace(/ \(w\)$/i, '').toLowerCase();
}

/** Plain names of everything a read found, for places that carry the values on rather than fill a form. */
export function fieldLabels(found: ExtractedFields): string[] {
  const labels: string[] = [];
  if (found.itemName) labels.push('name');
  if (found.merchant) labels.push('store');
  if (found.price !== undefined && found.price > 0) labels.push('price');
  if (found.purchaseDate) labels.push('purchase date');
  if (found.brand) labels.push('brand');
  if (found.modelNumber) labels.push('model');
  if (found.serialNumber) labels.push('serial number');
  for (const fact of found.facts ?? []) {
    const label = factLabel(fact.key);
    if (!labels.includes(label)) labels.push(label);
  }
  return labels;
}

/** "store, price and purchase date" */
export function listLabels(labels: readonly string[]): string {
  if (labels.length <= 1) return labels[0] ?? '';
  return `${labels.slice(0, -1).join(', ')} and ${labels[labels.length - 1]}`;
}
