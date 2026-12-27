import { capitalizeItemName } from '@/domain/assets/itemName';
import { DEFAULT_TIME, normalizeTime } from '@/domain/reminders/reminderSchedule';
import { warrantyEndAfterPurchaseChange } from '@/domain/assets/warranty';
import { isPackClass, parseWorkUse } from '@/domain/records/recordClass';
import { parseTaxRate } from '@/domain/tax/taxPresets';
import { isTaxRegionCode, taxRegionFor } from '@/domain/tax/taxRegions';
import { addDaysIso, addMonthsIso, isValidIsoDate, todayIso } from '@/lib/dates';
import { createId } from '@/lib/ids';
import { getActiveCurrency, parseMoneyInput } from '@/lib/money';
import type { Asset, AssetCategory, NewAssetInput, RecordClass } from '@/types/asset';

export type PriceTaxMode = 'included' | 'extra' | 'hidden';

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
  /** Another name this product goes by. Blank until entered. */
  secondName: string;
  brand: string;
  modelNumber: string;
  /** Empty until the owner or a scan chooses one. A new item does not start on Tech. */
  category: AssetCategory | '';
  /** The main item this accessory belongs to, or '' when standalone. */
  parentAssetId: string;
  /** Registry type id, or '' when the item was entered without one. */
  itemType: string;
  /** The owner's own filing label, or '' when they have not chosen one. */
  recordClass: RecordClass | '';
  /** Share of business or school use, as typed. Only read when `recordClass` is 'work' or 'school', or `taxClaimable` is on. */
  workUsePct: string;
  /** The owner intends to claim this, as a business or work expense or for school and family claims. Off until they turn it on. */
  taxClaimable: boolean;
  /** Currency code of the country whose tax applies, or '' to follow the currency. */
  taxRegion: string;
  serialNumber: string;
  purchasePrice: string;
  /** The currency the price is in. */
  currency: string;
  /** The tax amount (GST, VAT, sales tax) printed on the receipt, as typed. Optional, and never calculated. */
  gstPaid: string;
  /** The tax rate as a percent, such as `10` or `8.25`. Empty until the country default is filled in. */
  taxRate: string;
  /** Whether that tax is inside the price, on top, or not shown. Empty until the owner says. */
  priceTax: PriceTaxMode | '';
  /** What it would cost to replace today, as typed, in the same currency as the price. Optional. */
  replacementValue: string;
  /** What it is worth today (actual cash value), as typed. Optional. */
  actualCashValue: string;
  purchaseDate: string;
  warrantyEndDate: string;
  warrantyProvider: string;
  /** True when the owner has cover beyond the basic warranty. */
  extendedWarranty: boolean;
  /** Free text for that cover. Kept only while the toggle is on. */
  extendedWarrantyNote: string;
  store: string;
  location: string;
  maintenanceIntervalDays: string;
  nextServiceDate: string;
  /** `HH:mm`. Empty until a next service date is set, then 09:00 unless the owner chose another time. */
  nextServiceTime: string;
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
    secondName: '',
    brand: '',
    modelNumber: '',
    category: '',
    parentAssetId: '',
    itemType: '',
    recordClass: '',
    workUsePct: '100',
    taxClaimable: false,
    taxRegion: '',
    serialNumber: '',
    purchasePrice: '',
    currency: getActiveCurrency(),
    gstPaid: '',
    taxRate: '',
    priceTax: '',
    replacementValue: '',
    actualCashValue: '',
    purchaseDate,
    warrantyEndDate: addMonthsIso(purchaseDate, DEFAULT_WARRANTY_MONTHS),
    warrantyProvider: '',
    extendedWarranty: false,
    extendedWarrantyNote: '',
    store: '',
    location: '',
    maintenanceIntervalDays: '',
    nextServiceDate: '',
    nextServiceTime: '',
    serviceNotes: '',
    specs: [newSpecRow()],
  };
}

/**
 * The fields that change when the purchase date does. A warranty end date that sits one of the standard terms after
 * the old purchase date moves with it, so correcting the date never leaves a warranty that ended before it began.
 * An end date the owner typed in, or copied from a card, is not one of those terms and stays as it is.
 */
export function purchaseDatePatch(
  current: Pick<AssetFormValues, 'purchaseDate' | 'warrantyEndDate'>,
  purchaseDate: string
): Pick<AssetFormValues, 'purchaseDate' | 'warrantyEndDate'> {
  return {
    purchaseDate,
    warrantyEndDate: warrantyEndAfterPurchaseChange(current.purchaseDate, purchaseDate, current.warrantyEndDate),
  };
}

export function valuesFromAsset(
  asset: Asset,
  /** The routine service row, when the screen has loaded it. Keeps a calibration date out of the service field. */
  routine?: { date: string; time?: string }
): AssetFormValues {
  const specs = Object.entries(asset.specs).map(([key, value]) => newSpecRow(key, value));
  return {
    photoUri: asset.photoUrl,
    receiptUri: asset.receiptUrl ?? '',
    warrantyCardUri: '',
    name: asset.name,
    secondName: asset.secondName ?? '',
    brand: asset.brand,
    modelNumber: asset.modelNumber,
    category: asset.category,
    parentAssetId: asset.parentAssetId ?? '',
    itemType: asset.itemType ?? '',
    recordClass: asset.recordClass ?? '',
    workUsePct: String(asset.workUsePct ?? 100),
    taxClaimable: asset.taxClaimable === true,
    taxRegion: asset.taxRegion ?? '',
    serialNumber: asset.serialNumber ?? '',
    purchasePrice: String(asset.originalPrice ?? asset.purchasePrice),
    currency: asset.originalCurrency ?? asset.currency,
    gstPaid: asset.gstPaid === undefined ? '' : String(asset.gstPaid),
    taxRate: '',
    priceTax: asset.priceTax ?? '',
    replacementValue: asset.replacementValue === undefined ? '' : String(asset.replacementValue),
    actualCashValue: asset.actualCashValue === undefined ? '' : String(asset.actualCashValue),
    purchaseDate: asset.purchaseDate,
    warrantyEndDate: asset.warrantyEndDate,
    warrantyProvider: asset.warrantyProvider ?? '',
    extendedWarranty: asset.extendedWarranty === true,
    extendedWarrantyNote: asset.extendedWarrantyNote ?? '',
    store: asset.store ?? '',
    location: asset.location,
    maintenanceIntervalDays: asset.maintenanceIntervalDays ? String(asset.maintenanceIntervalDays) : '',
    nextServiceDate: routine ? routine.date : (asset.nextServiceDate ?? ''),
    nextServiceTime: (routine ? routine.date : asset.nextServiceDate)
      ? (routine?.time ?? asset.nextServiceTime ?? DEFAULT_TIME)
      : '',
    serviceNotes: asset.serviceNotes ?? '',
    specs: specs.length > 0 ? specs : [newSpecRow()],
  };
}

function blankToUndefined(text: string): string | undefined {
  const trimmed = text.trim();
  return trimmed === '' ? undefined : trimmed;
}

/** An optional money field: blank is "not entered", anything else was already checked by `formErrors`. */
function optionalAmount(text: string): number | undefined {
  return text.trim() === '' ? undefined : (parseMoneyInput(text) ?? undefined);
}

/**
 * The share of use (business use for Work, school use for School / Kids) only means something for a record in
 * one of those files, or one the owner marked as claimable.
 */
export function usesBusinessShare(values: Pick<AssetFormValues, 'recordClass' | 'taxClaimable'>): boolean {
  return isPackClass(values.recordClass) || values.taxClaimable;
}

export function formErrors(values: AssetFormValues): FormErrors {
  const errors: FormErrors = {};
  if (values.name.trim() === '') errors.name = 'Enter a name.';
  if (values.category === '') errors.category = 'Choose a category.';
  if (values.location.trim() === '') errors.location = 'Choose where it is kept.';
  if (parseMoneyInput(values.purchasePrice) === null) errors.purchasePrice = 'Enter the price you paid.';
  if (values.gstPaid.trim() !== '' && parseMoneyInput(values.gstPaid) === null) {
    errors.gstPaid = `Enter the ${taxRegionFor(values.taxRegion || values.currency).name} amount as printed on the receipt.`;
  }
  if (values.taxRate.trim() !== '' && parseTaxRate(values.taxRate) === null) {
    errors.taxRate = 'Enter a tax rate from 0 to 30, such as 10 or 8.25.';
  }
  if (values.recordClass === '') errors.recordClass = 'Choose how to file this record.';

  if (values.replacementValue.trim() !== '' && parseMoneyInput(values.replacementValue) === null) {
    errors.replacementValue = 'Enter the replacement cost as a number.';
  }
  if (values.actualCashValue.trim() !== '' && parseMoneyInput(values.actualCashValue) === null) {
    errors.actualCashValue = 'Enter the current value as a number.';
  }

  if (!isValidIsoDate(values.purchaseDate)) errors.purchaseDate = 'Pick the purchase date.';
  if (!isValidIsoDate(values.warrantyEndDate)) {
    errors.warrantyEndDate = 'Pick when the warranty ends.';
  } else if (isValidIsoDate(values.purchaseDate) && values.warrantyEndDate < values.purchaseDate) {
    errors.warrantyEndDate = 'Warranty cannot end before the purchase date.';
  }

  if (usesBusinessShare(values) && parseWorkUse(values.workUsePct) === null) {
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

/** The first message in `errors`, or undefined when there is none. The order is the one the checks run in. */
export function firstErrorMessage(errors: FormErrors): string | undefined {
  return Object.values(errors).find((message): message is string => Boolean(message));
}

export type FormResult = { ok: true; input: NewAssetInput } | { ok: false; errors: FormErrors };

/** Validates the form and converts it to a repository input. */
export function toAssetInput(values: AssetFormValues): FormResult {
  const errors = formErrors(values);
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  if (values.category === '') return { ok: false, errors };

  const interval = values.maintenanceIntervalDays.trim();
  const intervalDays = interval === '' ? undefined : Number(interval);
  // A service interval with no explicit date starts counting from today.
  const nextServiceDate =
    blankToUndefined(values.nextServiceDate) ?? (intervalDays ? addDaysIso(todayIso(), intervalDays) : undefined);
  // A date with no chosen clock time is 9:00 AM. An interval that invents the date gets the same default.
  const nextServiceTime = nextServiceDate ? (normalizeTime(values.nextServiceTime) ?? DEFAULT_TIME) : undefined;

  return {
    ok: true,
    input: {
      name: capitalizeItemName(values.name),
      secondName: blankToUndefined(values.secondName),
      brand: values.brand.trim(),
      modelNumber: values.modelNumber.trim(),
      category: values.category,
      parentAssetId: blankToUndefined(values.parentAssetId),
      priceTax: values.priceTax === '' ? undefined : values.priceTax,
      itemType: blankToUndefined(values.itemType),
      recordClass: values.recordClass === '' ? undefined : values.recordClass,
      workUsePct: usesBusinessShare(values) ? (parseWorkUse(values.workUsePct) ?? 100) : 100,
      taxClaimable: values.taxClaimable ? true : undefined,
      // Only a region that differs from the one the currency gives is an override worth keeping.
      taxRegion:
        isTaxRegionCode(values.taxRegion) && values.taxRegion !== values.currency ? values.taxRegion : undefined,
      serialNumber: blankToUndefined(values.serialNumber),
      purchasePrice: parseMoneyInput(values.purchasePrice) ?? 0,
      gstPaid:
        values.priceTax === 'hidden' || values.gstPaid.trim() === ''
          ? undefined
          : (parseMoneyInput(values.gstPaid) ?? undefined),
      currency: values.currency,
      replacementValue: optionalAmount(values.replacementValue),
      actualCashValue: optionalAmount(values.actualCashValue),
      purchaseDate: values.purchaseDate,
      warrantyEndDate: values.warrantyEndDate,
      warrantyProvider: blankToUndefined(values.warrantyProvider),
      extendedWarranty: values.extendedWarranty,
      extendedWarrantyNote: values.extendedWarranty ? blankToUndefined(values.extendedWarrantyNote) : undefined,
      store: blankToUndefined(values.store),
      photoUrl: values.photoUri,
      receiptUrl: blankToUndefined(values.receiptUri),
      warrantyCardUrl: blankToUndefined(values.warrantyCardUri),
      location: values.location.trim(),
      specs: Object.fromEntries(values.specs.map((row) => [row.key, row.value])),
      maintenanceIntervalDays: intervalDays,
      nextServiceDate,
      nextServiceTime,
      serviceNotes: blankToUndefined(values.serviceNotes),
    },
  };
}
