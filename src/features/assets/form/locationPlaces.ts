import type { AccountType } from '@/domain/account/accountType';
import { taxRegionFor } from '@/domain/tax/taxRegions';

/** Household places. A personal account chooses from these. */
export const HOME_PLACES = [
  'Home',
  'Kitchen',
  'Living room',
  'Bedroom',
  'Wardrobe',
  'Home office',
  'Garage',
  'Workshop',
  'Outdoor',
  'Vehicle',
  'Storage',
  'Safe',
] as const;

/** Workplace places. A business account, or an item filed as Work, chooses from these. */
export const OFFICE_PLACES = [
  'Office',
  'Warehouse',
  'Workshop',
  'Shop',
  'Server room',
  'Vehicle',
  'Site',
  'Storage',
  'Home office',
  'Outdoor',
] as const;

/** Longer chip labels for a home. The stored value stays the short place, so older records still match. */
const HOME_LABELS: Readonly<Record<string, string>> = {
  Workshop: 'Workshop / shed',
  Vehicle: 'Vehicle / van',
  Storage: 'Storage / attic / laundry',
};

/** Longer chip labels for a workplace. The stored value stays the short place. */
const WORK_LABELS: Readonly<Record<string, string>> = {
  Workshop: 'Workshop / site',
  Shop: 'Retail / storefront',
  Vehicle: 'Fleet / work vehicle',
  Storage: 'Storage',
  'Server room': 'Server room',
};

export function placeLabel(place: string, workplace = false): string {
  const labels = workplace ? WORK_LABELS : HOME_LABELS;
  return labels[place] ?? place;
}

/** True when the place list should be the workplace one. */
export function workplacePlaces(accountType: AccountType, recordClass = ''): boolean {
  return accountType === 'business' || recordClass === 'work';
}

/**
 * The name of the tax on a purchase where this currency is used. It is a label only.
 * Regista does not decide that any amount can be claimed.
 */
export function taxName(currency: string): string {
  return taxRegionFor(currency).name;
}

/** The places offered for this item. Work filing uses the workplace list even on a Residential plan. */
export function placesFor(accountType: AccountType, recordClass = ''): readonly string[] {
  return workplacePlaces(accountType, recordClass) ? OFFICE_PLACES : HOME_PLACES;
}

/**
 * Chip options for the place field. A saved place that is not in the list stays available,
 * so an older record is not cleared.
 */
export function locationOptions(accountType: AccountType, current: string, recordClass = ''): { value: string; label: string }[] {
  const places = placesFor(accountType, recordClass);
  const workplace = workplacePlaces(accountType, recordClass);
  const trimmed = current.trim();
  const known = places.some((place) => place.toLowerCase() === trimmed.toLowerCase());
  const list = trimmed !== '' && !known ? [trimmed, ...places] : [...places];
  return list.map((place) => ({ value: place, label: placeLabel(place, workplace) }));
}

/** The saved place matched to a chip, ignoring capitals. */
export function selectedPlace(accountType: AccountType, current: string, recordClass = ''): string | undefined {
  const trimmed = current.trim().toLowerCase();
  if (trimmed === '') return undefined;
  return locationOptions(accountType, current, recordClass).find((option) => option.value.toLowerCase() === trimmed)?.value;
}

/** What the info button says. The tax name follows the currency. Nothing here is a ruling on a claim. */
export function locationInfo(accountType: AccountType, currency: string, recordClass = ''): { title: string; message: string } {
  const tax = taxName(currency);
  const caution = `Regista does not decide what you can claim as ${tax}. Confirm it with a tax agent.`;
  if (workplacePlaces(accountType, recordClass)) {
    return {
      title: 'Where it is kept',
      message: `These are workplace places: the office, a warehouse, a workshop or site, the shop floor, a server room, and a work vehicle. A registered business may be able to claim ${tax} on equipment kept for the work. ${caution}`,
    };
  }
  return {
    title: 'Where it is kept',
    message: `These are household places. A purchase kept at home is personal use and is generally not claimed as ${tax}. File the item as Work / Business to choose the office, warehouse, workshop, shop, server room, or a work vehicle. ${caution}`,
  };
}
