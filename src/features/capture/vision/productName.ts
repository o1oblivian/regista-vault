import { ASSET_CATEGORIES } from '@/types/asset';

import type { ExtractedFields } from '../extract/parseDocumentText';
import { suggestCategory } from './suggestCategory';

/**
 * A search string worth sending. A brand plus a model, a model on its own, or a brand plus a recognised kind of
 * thing. A bare label such as "laptop" is not searched: that lookup only restates the category.
 */
export function productQuery(fields: ExtractedFields | null, labels: readonly string[]): string | null {
  const brand = fields?.brand?.trim() ?? '';
  const model = fields?.modelNumber?.trim() ?? '';
  if (brand !== '' && model !== '') return `${brand} ${model}`;
  if (model.length >= 4) return model;
  const kind = labels.map((label) => label.trim()).find((label) => label.length >= 4 && suggestCategory(label, ASSET_CATEGORIES));
  if (brand !== '' && kind) return `${brand} ${kind}`;
  return null;
}

/**
 * A typed name that is specific enough to look up: more than one word, and either a recognised product kind or a
 * model-like digit. "Work top" is two words and neither, so it is left alone.
 */
export function queryFromName(name: string): string | null {
  const trimmed = name.trim();
  const words = trimmed.split(/\s+/).filter(Boolean);
  if (trimmed.length < 4 || words.length < 2) return null;
  if (!suggestCategory(trimmed, ASSET_CATEGORIES) && !/\d/.test(trimmed)) return null;
  return trimmed;
}

/** The first usable title from a lookup. Null when the lookup found nothing worth writing into the name field. */
export function pickSuggestedName(results: readonly { title: string }[]): string | null {
  const title = results.map((result) => result.title.replace(/\s+/g, ' ').trim()).find((value) => value.length >= 4);
  return title ?? null;
}
