import { roundMoney } from '@/lib/money';
import type { Asset, AssetCategory } from '@/types/asset';

/** `all` is every purchase year. A year is the four digits of the purchase date. */
export type CostBasisYear = 'all' | string;

export function purchaseYear(date: string): string {
  return date.slice(0, 4);
}

/** Purchase years that hold something, newest first. */
export function costBasisYears(assets: readonly Pick<Asset, 'purchaseDate'>[]): string[] {
  const years = new Set<string>();
  for (const asset of assets) {
    const year = purchaseYear(asset.purchaseDate);
    if (/^\d{4}$/.test(year)) years.add(year);
  }
  return [...years].sort((a, b) => (a < b ? 1 : a > b ? -1 : 0));
}

export function inCostBasisYear<T extends Pick<Asset, 'purchaseDate'>>(assets: readonly T[], year: CostBasisYear): T[] {
  if (year === 'all') return [...assets];
  return assets.filter((asset) => purchaseYear(asset.purchaseDate) === year);
}

export function inCategory<T extends Pick<Asset, 'category'>>(assets: readonly T[], category: AssetCategory | null): T[] {
  if (category === null) return [...assets];
  return assets.filter((asset) => asset.category === category);
}

export interface YearBand<T> {
  year: string;
  count: number;
  total: number;
  assets: T[];
}

/**
 * Holdings already in the chosen sort, gathered under their purchase year, newest year first.
 * Order inside a year is the order the assets arrived in.
 */
export function bandsByYear<T extends Pick<Asset, 'purchaseDate' | 'purchasePrice'>>(assets: readonly T[]): YearBand<T>[] {
  const bands = new Map<string, T[]>();
  for (const asset of assets) {
    const year = purchaseYear(asset.purchaseDate);
    const band = bands.get(year);
    if (band) band.push(asset);
    else bands.set(year, [asset]);
  }
  return [...bands.entries()]
    .sort(([a], [b]) => (a < b ? 1 : -1))
    .map(([year, items]) => ({
      year,
      count: items.length,
      total: roundMoney(items.reduce((sum, item) => sum + item.purchasePrice, 0)),
      assets: items,
    }));
}
