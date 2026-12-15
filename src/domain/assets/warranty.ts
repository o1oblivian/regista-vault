import { addMonthsIso, isValidIsoDate } from '@/lib/dates';

/** The warranty lengths the app offers as chips, in months. A warranty that follows one of them moves with the purchase date. */
export const WARRANTY_TERM_MONTHS: readonly number[] = [12, 24, 36, 60];

/**
 * Where a warranty ends once the purchase date is corrected. An end date that sits one of the standard terms after
 * the old purchase date moves with it, so fixing the date never leaves a warranty that ended before it began, or one
 * that still shows "covered" a year after the cover really ran out. An end date the owner typed in, or copied from a
 * card, is not one of those terms and stays exactly as it is.
 */
export function warrantyEndAfterPurchaseChange(previousPurchase: string, nextPurchase: string, warrantyEnd: string): string {
  if (!isValidIsoDate(previousPurchase) || !isValidIsoDate(nextPurchase) || !isValidIsoDate(warrantyEnd)) return warrantyEnd;
  const term = WARRANTY_TERM_MONTHS.find((months) => addMonthsIso(previousPurchase, months) === warrantyEnd);
  return term === undefined ? warrantyEnd : addMonthsIso(nextPurchase, term);
}
