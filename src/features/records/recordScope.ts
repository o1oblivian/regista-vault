import { RECORD_CLASS_LABELS, type PackClass } from '@/domain/records/recordClass';
import { isClaimable } from '@/features/tax/taxStatus';
import type { Asset } from '@/types/asset';

/**
 * Which of the owner's records an export or summary covers: everything, or only the items filed as Work /
 * Business or as School / Kids. Both files get exactly the same treatment.
 */
export type RecordScope = 'all' | PackClass;

export const RECORD_SCOPES: readonly { value: RecordScope; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'work', label: RECORD_CLASS_LABELS.work },
  { value: 'school', label: RECORD_CLASS_LABELS.school },
];

export interface ScopeFilter {
  scope: RecordScope;
  /** Keep only the items the owner marked "Tax deductible / claimable". */
  claimableOnly: boolean;
}

/** Everything the owner has recorded. */
export const WHOLE_COLLECTION: ScopeFilter = { scope: 'all', claimableOnly: false };

/** Reads a route or stored value as a scope, falling back to All for anything else. */
export function parseScope(value: unknown): RecordScope {
  return value === 'work' || value === 'school' ? value : 'all';
}

/** The items the filter covers, in the order given. Items with no file only appear under All. */
export function scopeAssets<T extends Pick<Asset, 'recordClass' | 'taxClaimable'>>(
  assets: readonly T[],
  filter: ScopeFilter = WHOLE_COLLECTION
): T[] {
  return assets.filter(
    (asset) => (filter.scope === 'all' || asset.recordClass === filter.scope) && (!filter.claimableOnly || isClaimable(asset))
  );
}

/** "All items", "School / Kids" or "School / Kids · claimable only", for a sheet or a confirmation. */
export function scopeLabel(filter: ScopeFilter): string {
  const base = filter.scope === 'all' ? 'All items' : RECORD_CLASS_LABELS[filter.scope];
  return filter.claimableOnly ? `${base} · claimable only` : base;
}

/** "", "school", "school-claimable" or "claimable": the part of a file name that says what the file holds. */
export function scopeFileTag(filter: ScopeFilter): string {
  return [filter.scope === 'all' ? '' : filter.scope, filter.claimableOnly ? 'claimable' : ''].filter((part) => part !== '').join('-');
}

/**
 * `regista-collection-school-claimable-2026-12-13.csv`. The scope sits in the name so a file forwarded to an
 * accountant, a school or an insurer says what it holds before it is opened.
 */
export function exportFileName(base: string, filter: ScopeFilter, today: string, extension = 'csv'): string {
  return `${[base, scopeFileTag(filter), today].filter((part) => part !== '').join('-')}.${extension}`;
}
