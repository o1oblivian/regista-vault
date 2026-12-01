import { addDaysIso, addMonthsIso, isValidIsoDate, todayIso } from '@/lib/dates';
import { createId } from '@/lib/ids';
import { getActiveCurrency, parseMoneyInput } from '@/lib/money';
import { parseWorkUse } from '@/features/records/recordClass';
import type { Asset, AssetCategory, NewAssetInput, RecordClass } from '@/types/asset';

export interface SpecRow {
  id: string;
  key: string;
  value: string;
}

/** Every field as the user typed it. Parsed and validated only on submit. */
export interface AssetFormValues {
  photoUri: string;
  receiptUri: string;
  warrantyCardUri: string;
  name: string;
  brand: string;
  modelNumber: string;
  category: AssetCategory;
  /** Registry type id, or '' when the item was entered without one. */
  itemType: string;
  /** The owner's own filing label, or '' when they have not chosen one. */
  recordClass: RecordClass | '';
  /** Share of use for a work item, as typed. Only read when `recordClass` is 'work'. */
  workUsePct: string;
  serialNumber: string;
  purchasePrice: string;
  /** The currency the price is in. */
  currency: string;
  /** The GST amount printed on the receipt, as typed. Optional, and never calculated. */
  gstPaid: string;
  purchaseDate: string;
  warrantyEndDate: string;
  warrantyProvider: string;
  store: string;
  location: string;
  maintenanceIntervalDays: string;
  nextServiceDate: string;
  serviceNotes: string;
  specs: SpecRow[];
}

export type FormErrors = Partial<Record<keyof AssetFormValues, string>>;

export const DEFAULT_WARRANTY_MONTHS = 12;

export function newSpecRow(key = '', value = ''): SpecRow {
  return { id: createId('spec'), key, value };
}

export function emptyFormValues(): AssetFormValues {
  const purchaseDate = todayIso();
  return {
    photoUri: '',
    receiptUri: '',
    warrantyCardUri: '',
    name: '',
    brand: '',
    modelNumber: '',
    category: 'tech',
    itemType: '',
    recordClass: '',
    workUsePct: '100',
    serialNumber: '',
    purchasePrice: '',
    currency: getActiveCurrency(),
    gstPaid: '',
    purchaseDate,
    warrantyEndDate: addMonthsIso(purchaseDate, DEFAULT_WARRANTY_MONTHS),
    warrantyProvider: '',
    store: '',
    location: '',
    maintenanceIntervalDays: '',
    nextServiceDate: '',
    serviceNotes: '',
    specs: [newSpecRow()],
  };
}

export function valuesFromAsset(asset: Asset): AssetFormValues {
  const specs = Object.entries(asset.specs).map(([key, value]) => newSpecRow(key, value));
  return {
    photoUri: asset.photoUrl,
    receiptUri: asset.receiptUrl ?? '',
    warrantyCardUri: '',
    name: asset.name,
    brand: asset.brand,
    modelNumber: asset.modelNumber,
    category: asset.category,
    itemType: asset.itemType ?? '',
    recordClass: asset.recordClass ?? '',
    workUsePct: String(asset.workUsePct ?? 100),
    serialNumber: asset.serialNumber ?? '',
    purchasePrice: String(asset.originalPrice ?? asset.purchasePrice),
    currency: asset.originalCurrency ?? asset.currency,
    gstPaid: asset.gstPaid === undefined ? '' : String(asset.gstPaid),
    purchaseDate: asset.purchaseDate,
    warrantyEndDate: asset.warrantyEndDate,
    warrantyProvider: asset.warrantyProvider ?? '',
    store: asset.store ?? '',
    location: asset.location,
    maintenanceIntervalDays: asset.maintenanceIntervalDays ? String(asset.maintenanceIntervalDays) : '',
    nextServiceDate: asset.nextServiceDate ?? '',
    serviceNotes: asset.serviceNotes ?? '',
    specs: specs.length > 0 ? specs : [newSpecRow()],
  };
}

function blankToUndefined(text: string): string | undefined {
  const trimmed = text.trim();
  return trimmed === '' ? undefined : trimmed;
}

function validate(values: AssetFormValues): FormErrors {
  const errors: FormErrors = {};
  if (values.name.trim() === '') errors.name = 'Enter a name.';
  if (values.location.trim() === '') errors.location = 'Where is it kept? For example "Office Rack".';
  if (parseMoneyInput(values.purchasePrice) === null) errors.purchasePrice = 'Enter the price you paid.';
  if (values.gstPaid.trim() !== '' && parseMoneyInput(values.gstPaid) === null) errors.gstPaid = 'Enter the GST amount as printed on the receipt.';

  if (!isValidIsoDate(values.purchaseDate)) errors.purchaseDate = 'Pick the purchase date.';
  if (!isValidIsoDate(values.warrantyEndDate)) {
    errors.warrantyEndDate = 'Pick when the warranty ends.';
  } else if (isValidIsoDate(values.purchaseDate) && values.warrantyEndDate < values.purchaseDate) {
    errors.warrantyEndDate = 'Warranty cannot end before the purchase date.';
  }

  if (values.recordClass === 'work' && parseWorkUse(values.workUsePct) === null) {
    errors.workUsePct = 'Enter a whole number from 1 to 100.';
  }

  const interval = values.maintenanceIntervalDays.trim();
  if (interval !== '' && !/^[1-9]\d{0,4}$/.test(interval)) {
    errors.maintenanceIntervalDays = 'Use a whole number of days, such as 180.';
  }
  if (values.nextServiceDate !== '' && !isValidIsoDate(values.nextServiceDate)) {
    errors.nextServiceDate = 'Pick a valid date.';
  }
  return errors;
}

export type FormResult = { ok: true; input: NewAssetInput } | { ok: false; errors: FormErrors };

/** Validates the form and converts it to a repository input. */
export function toAssetInput(values: AssetFormValues): FormResult {
  const errors = validate(values);
  if (Object.keys(errors).length > 0) return { ok: false, errors };

  const interval = values.maintenanceIntervalDays.trim();
  const intervalDays = interval === '' ? undefined : Number(interval);
  // A service interval with no explicit date starts counting from today.
  const nextServiceDate =
    blankToUndefined(values.nextServiceDate) ?? (intervalDays ? addDaysIso(todayIso(), intervalDays) : undefined);

  return {
    ok: true,
    input: {
      name: values.name.trim(),
      brand: values.brand.trim(),
      modelNumber: values.modelNumber.trim(),
      category: values.category,
      itemType: blankToUndefined(values.itemType),
      recordClass: values.recordClass === '' ? undefined : values.recordClass,
      workUsePct: values.recordClass === 'work' ? (parseWorkUse(values.workUsePct) ?? 100) : 100,
      serialNumber: blankToUndefined(values.serialNumber),
      purchasePrice: parseMoneyInput(values.purchasePrice) ?? 0,
      gstPaid: values.gstPaid.trim() === '' ? undefined : (parseMoneyInput(values.gstPaid) ?? undefined),
      currency: values.currency,
      purchaseDate: values.purchaseDate,
      warrantyEndDate: values.warrantyEndDate,
      warrantyProvider: blankToUndefined(values.warrantyProvider),
      store: blankToUndefined(values.store),
      photoUrl: values.photoUri,
      receiptUrl: blankToUndefined(values.receiptUri),
      warrantyCardUrl: blankToUndefined(values.warrantyCardUri),
      location: values.location.trim(),
      specs: Object.fromEntries(values.specs.map((row) => [row.key, row.value])),
      maintenanceIntervalDays: intervalDays,
      nextServiceDate,
      serviceNotes: blankToUndefined(values.serviceNotes),
    },
  };
}
