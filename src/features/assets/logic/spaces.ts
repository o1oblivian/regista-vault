import type { Asset } from '@/types/asset';

export interface Space {
  /** The location text as entered, trimmed. */
  name: string;
  count: number;
  /** What was paid for the items kept here. */
  total: number;
}

/**
 * The collection grouped by where it is kept, like accounts on a banking home screen: the most valuable
 * place first. Names that differ only in case or spacing are one place, labelled as first seen.
 */
export function computeSpaces(assets: readonly Asset[]): Space[] {
  const spaces = new Map<string, Space>();
  for (const asset of assets) {
    const name = asset.location.trim() || 'Unsorted';
    const key = name.toLowerCase();
    const space = spaces.get(key) ?? { name, count: 0, total: 0 };
    space.count += 1;
    space.total += asset.purchasePrice;
    spaces.set(key, space);
  }
  return [...spaces.values()].sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
}

/** True when the asset is kept in the given space (same matching as `computeSpaces`). */
export function isInSpace(asset: Asset, spaceName: string): boolean {
  const name = asset.location.trim() || 'Unsorted';
  return name.toLowerCase() === spaceName.trim().toLowerCase();
}
