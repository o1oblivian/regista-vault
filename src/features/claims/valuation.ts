import { daysBetweenIso } from '@/lib/dates';
import { convertAmount } from '@/lib/exchange';
import type { Asset, AssetCategory } from '@/types/asset';

/**
 * Years an item of this kind is assumed to stay useful, for the straight-line estimate of its current value.
 * `null` means the item usually holds its value (watches, jewellery, instruments, collectibles, wine), so no
 * decline is assumed. These are rough planning figures, not valuations and not tax effective lives.
 */
export const USEFUL_LIFE_YEARS: Readonly<Record<AssetCategory, number | null>> = {
  footwear: 3,
  bags: 8,
  accessories: 4,
  watches: null,
  jewellery: null,
  tech: 4,
  electronics: 4,
  cameras: 6,
  audio: 7,
  machinery: 10,
  cars: 8,
  garden: 8,
  safety: 5,
  appliances: 10,
  mobility: 8,
  fitness: 7,
  gaming: 5,
  outdoor: 7,
  instruments: null,
  eyewear: 4,
  furniture: 10,
  fragrance: 3,
  apparel: 5,
  collectibles: null,
  wine: null,
  it: 4,
  plant: 12,
  trades: 8,
  vehicles: 8,
  fitout: 10,
  hospitality: 8,
  retail: 8,
  studio: 6,
  warehouse: 10,
  security: 6,
  grounds: 8,
  facility: 10,
  clinical: 8,
  telecom: 5,
  testing: 8,
};

/** The estimate never falls below this share of the base value. */
export const ESTIMATE_FLOOR = 0.1;

const DAYS_PER_YEAR = 365.25;

/** Where a figure came from, so an export never passes an estimate off as the owner's number. */
export type ValueSource = 'owner' | 'purchase-price' | 'estimate';

export interface ClaimValues {
  /** All three are in `currency`: the currency the item was bought in. */
  currency: string;
  purchase: number;
  replacement: number;
  replacementSource: Extract<ValueSource, 'owner' | 'purchase-price'>;
  /** Actual cash value: what it is worth today. */
  acv: number;
  acvSource: Extract<ValueSource, 'owner' | 'estimate'>;
  /** The note printed beside an estimated ACV, or '' when the owner gave the figure. */
  acvNote: string;
}

const round2 = (value: number): number => Math.round(value * 100) / 100;

/** Straight-line decline from `base` over the useful life, never below `ESTIMATE_FLOOR`; flat for lasting kinds. */
export function estimateCurrentValue(base: number, category: AssetCategory, purchaseDate: string, today: string): number {
  const life = USEFUL_LIFE_YEARS[category];
  if (life === null) return round2(base);
  const years = Math.max(0, daysBetweenIso(purchaseDate, today)) / DAYS_PER_YEAR;
  return round2(base * Math.max(ESTIMATE_FLOOR, 1 - years / life));
}

/** The three figures a claim asks for, with where each came from. */
export function claimValuesOf(asset: Asset, today: string): ClaimValues {
  const currency = asset.originalCurrency ?? asset.currency;
  const purchase = asset.originalPrice ?? asset.purchasePrice;
  const replacementFromOwner = asset.replacementValue !== undefined;
  const replacement = asset.replacementValue ?? purchase;
  if (asset.actualCashValue !== undefined) {
    return {
      currency,
      purchase,
      replacement,
      replacementSource: replacementFromOwner ? 'owner' : 'purchase-price',
      acv: asset.actualCashValue,
      acvSource: 'owner',
      acvNote: '',
    };
  }
  const life = USEFUL_LIFE_YEARS[asset.category];
  return {
    currency,
    purchase,
    replacement,
    replacementSource: replacementFromOwner ? 'owner' : 'purchase-price',
    acv: estimateCurrentValue(replacement, asset.category, asset.purchaseDate, today),
    acvSource: 'estimate',
    acvNote:
      life === null
        ? 'Estimate: this kind of item usually holds its value, so no decline is assumed.'
        : `Estimate: straight-line over ${life} years from the purchase date, to no less than ${Math.round(ESTIMATE_FLOOR * 100)}%. Not an appraisal.`,
  };
}

export interface RollupRow {
  label: string;
  count: number;
  /** In the owner's home currency. */
  purchase: number;
  replacement: number;
  acv: number;
  /** Items in this row whose replacement value is the purchase price or whose ACV is an estimate. */
  estimated: number;
}

export interface Rollup {
  rows: RollupRow[];
  total: RollupRow;
}

/**
 * Totals by category or by room, in the owner's home currency, largest replacement value first. Every item is
 * converted from the currency it was bought in, and a row counts how many of its figures are estimates.
 */
export function rollUp(
  assets: readonly Asset[],
  by: (asset: Asset) => string,
  home: string,
  today: string
): Rollup {
  const groups = new Map<string, RollupRow>();
  const total: RollupRow = { label: 'Total', count: 0, purchase: 0, replacement: 0, acv: 0, estimated: 0 };
  for (const asset of assets) {
    const values = claimValuesOf(asset, today);
    const label = by(asset).trim() || 'Not recorded';
    const row = groups.get(label) ?? { label, count: 0, purchase: 0, replacement: 0, acv: 0, estimated: 0 };
    const guessed = values.replacementSource === 'purchase-price' || values.acvSource === 'estimate' ? 1 : 0;
    for (const target of [row, total]) {
      target.count += 1;
      target.purchase += convertAmount(values.purchase, values.currency, home);
      target.replacement += convertAmount(values.replacement, values.currency, home);
      target.acv += convertAmount(values.acv, values.currency, home);
      target.estimated += guessed;
    }
    groups.set(label, row);
  }
  const rows = [...groups.values()]
    .map((row) => ({ ...row, purchase: round2(row.purchase), replacement: round2(row.replacement), acv: round2(row.acv) }))
    .sort((a, b) => b.replacement - a.replacement || a.label.localeCompare(b.label));
  return {
    rows,
    total: { ...total, purchase: round2(total.purchase), replacement: round2(total.replacement), acv: round2(total.acv) },
  };
}
