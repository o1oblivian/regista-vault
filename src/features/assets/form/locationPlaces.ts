import type { AccountType } from '@/features/account/accountType';

/** Household places. A personal account chooses from these. */
export const HOME_PLACES = ['Home', 'Kitchen', 'Living room', 'Bedroom', 'Garage', 'Safe'] as const;

/** Workplace places. A business account chooses from these. */
export const OFFICE_PLACES = ['Office', 'Workshop', 'Warehouse', 'Shop', 'Site', 'Vehicle'] as const;

/**
 * The name of the tax on a purchase where this currency is used. It is a label only.
 * Regista does not decide that any amount can be claimed.
 */
const TAX_NAMES: Record<string, string> = {
  AUD: 'GST',
  NZD: 'GST',
  USD: 'sales tax',
  CAD: 'GST/HST',
  GBP: 'VAT',
  EUR: 'VAT',
  CHF: 'VAT',
  INR: 'GST',
  SGD: 'GST',
  JPY: 'consumption tax',
  AED: 'VAT',
  ZAR: 'VAT',
};

export function taxName(currency: string): string {
  return TAX_NAMES[currency] ?? 'tax';
}

/** The places offered for this account. A dual account sees the household list and the workplace list. */
export function placesFor(accountType: AccountType): readonly string[] {
  if (accountType === 'business') return OFFICE_PLACES;
  if (accountType === 'dual') return [...HOME_PLACES, ...OFFICE_PLACES];
  return HOME_PLACES;
}

/**
 * Chip options for the place field. A saved place that is not in the list stays available,
 * so an older record is not cleared.
 */
export function locationOptions(accountType: AccountType, current: string): { value: string; label: string }[] {
  const places = placesFor(accountType);
  const trimmed = current.trim();
  const known = places.some((place) => place.toLowerCase() === trimmed.toLowerCase());
  const list = trimmed !== '' && !known ? [trimmed, ...places] : [...places];
  return list.map((place) => ({ value: place, label: place }));
}

/** The saved place matched to a chip, ignoring capitals. */
export function selectedPlace(accountType: AccountType, current: string): string | undefined {
  const trimmed = current.trim().toLowerCase();
  if (trimmed === '') return undefined;
  return locationOptions(accountType, current).find((option) => option.value.toLowerCase() === trimmed)?.value;
}

/** What the info button says. The tax name follows the currency. Nothing here is a ruling on a claim. */
export function locationInfo(accountType: AccountType, currency: string): { title: string; message: string } {
  const tax = taxName(currency);
  const caution = `Regista does not decide what you can claim as ${tax}. Confirm it with a tax agent.`;
  if (accountType === 'business') {
    return {
      title: 'Where it is kept',
      message: `These are workplace places. A purchase kept at the office may be claimed as ${tax} by a business that is registered to do so. Home is the household choice, on a personal account, and is generally not claimed. ${caution}`,
    };
  }
  if (accountType === 'dual') {
    return {
      title: 'Where it is kept',
      message: `Home and the rooms around it are household places, and are generally not claimed as ${tax}. Office and the other workplace places are where a business keeps its gear, and a registered business may be able to claim ${tax}. ${caution}`,
    };
  }
  return {
    title: 'Where it is kept',
    message: `These are household places. A purchase kept at home is personal use and is generally not claimed as ${tax}. Office is the workplace choice, on a business account, where a registered business may be able to claim ${tax}. ${caution}`,
  };
}
