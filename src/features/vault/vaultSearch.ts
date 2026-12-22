import { CATEGORY_LABELS, CATEGORY_SHORT_LABELS } from '@/domain/assets/categories';
import { formatShortDate, toIsoDate } from '@/lib/dates';
import type { Asset, VaultDocument } from '@/types/asset';

import { DOCUMENT_KIND_LABELS } from './documentKinds';

const compact = (value: string | undefined): string => (value ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

const MONTHS = new Set([
  'jan',
  'january',
  'feb',
  'february',
  'mar',
  'march',
  'apr',
  'april',
  'may',
  'jun',
  'june',
  'jul',
  'july',
  'aug',
  'august',
  'sep',
  'sept',
  'september',
  'oct',
  'october',
  'nov',
  'november',
  'dec',
  'december',
]);

function parts(...values: (string | undefined)[]): string[] {
  return values.filter((part): part is string => typeof part === 'string' && part.trim() !== '');
}

function createdIso(document: VaultDocument): string {
  const created = new Date(document.createdAt);
  return Number.isNaN(created.getTime()) ? '' : toIsoDate(created);
}

/** The date printed on the vault row. A date query matches this day, not a different purchase date. */
function documentDateFields(document: VaultDocument): string[] {
  const iso = createdIso(document);
  return parts(iso, iso ? formatShortDate(iso) : undefined);
}

function shortDocumentDate(document: VaultDocument): string {
  const iso = createdIso(document);
  return iso ? formatShortDate(iso) : '';
}

/** Everything a vault search can match, from the stored document and the item it belongs to. Receipt file text is not stored. */
function searchFields(document: VaultDocument, asset: Asset | undefined): string[] {
  return parts(
    document.title,
    document.assetName,
    DOCUMENT_KIND_LABELS[document.kind],
    ...documentDateFields(document),
    asset?.name,
    asset?.secondName,
    asset?.brand,
    asset?.modelNumber,
    asset?.serialNumber,
    asset?.store,
    asset ? CATEGORY_LABELS[asset.category] : undefined,
    asset ? CATEGORY_SHORT_LABELS[asset.category] : undefined,
    asset?.purchaseDate,
    asset?.purchaseDate ? formatShortDate(asset.purchaseDate) : undefined
  );
}

function fieldMatches(field: string, word: string): boolean {
  const lower = field.toLowerCase();
  if (lower.includes(word)) return true;
  const compactWord = compact(word);
  return compactWord !== '' && compact(field).includes(compactWord);
}

function isDateWord(word: string): boolean {
  return MONTHS.has(word) || /^\d+$/.test(word) || /^\d{4}-\d{2}-\d{2}$/.test(word);
}

/** Day and year match the printed date as whole numbers, so "12" does not match the month inside 2026-12-13. */
function documentDateMatches(document: VaultDocument, word: string): boolean {
  if (/^\d+$/.test(word)) {
    return shortDocumentDate(document).toLowerCase().split(/[^0-9]+/).includes(word);
  }
  return documentDateFields(document).some((field) => fieldMatches(field, word));
}

/**
 * Documents whose stored title, item, store, category, serial, model or date match every search word.
 * A multi-word query such as "13 dec" matches only when the full phrase, or every word, is present.
 * An empty search keeps the list as it is.
 */
export function filterDocuments(
  documents: readonly VaultDocument[],
  assetsById: ReadonlyMap<string, Asset>,
  query: string
): VaultDocument[] {
  const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [...documents];
  const phrase = words.join(' ');
  const dateQuery = words.some((word) => MONTHS.has(word));
  return documents.filter((document) => {
    const asset = document.assetId ? assetsById.get(document.assetId) : undefined;
    const fields = searchFields(document, asset);
    const haystack = (dateQuery ? documentDateFields(document) : fields).join(' ').toLowerCase();
    if (!dateQuery && haystack.includes(phrase)) return true;
    if (dateQuery && documentDateFields(document).join(' ').toLowerCase().includes(phrase)) return true;
    return words.every((word) => {
      if (dateQuery && isDateWord(word)) return documentDateMatches(document, word);
      return fields.some((field) => fieldMatches(field, word));
    });
  });
}
