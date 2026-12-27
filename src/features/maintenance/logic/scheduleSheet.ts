import type { Asset } from '@/types/asset';

/** Blank means no repeat; out-of-range or non-numeric text is invalid. */
export function intervalFrom(text: string): number | undefined | 'bad' {
  const trimmed = text.trim();
  if (trimmed === '') return undefined;
  if (!/^[1-9]\d{0,3}$/.test(trimmed)) return 'bad';
  const days = Number(trimmed);
  return days >= 1 && days <= 3650 ? days : 'bad';
}

/** The first few matching items for the Schedule sheet picker. */
export function filterScheduleAssets(assets: readonly Asset[], query: string, limit = 12): Asset[] {
  const needle = query.trim().toLowerCase();
  const list = needle === '' ? assets : assets.filter((asset) => asset.name.toLowerCase().includes(needle));
  return list.slice(0, limit);
}

/** Once an item is chosen, collapse the search and list to its card until Change is tapped. */
export function showSchedulePicker(picking: boolean, selected: Asset | undefined): boolean {
  return picking || !selected;
}
