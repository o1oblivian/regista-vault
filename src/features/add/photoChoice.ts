import { inferSpec } from '@/features/catalog/logic/specHeuristics';
import type { AssetCategory } from '@/types/asset';

export interface PhotoChoice {
  uri: string;
  /** True when this is a picture of the kind of product (a speaker, a fridge), not of this model. */
  isStandIn: boolean;
}

/**
 * The category's picture, for a form that has no photo of this item yet. Blank when nothing has been named
 * or categorised, and when that category has no suitable picture. It is never a photo of this exact model.
 */
export function categoryStandInImage(name: string, category: AssetCategory | ''): string | undefined {
  if (category === '' && name.trim() === '') return undefined;
  const image = inferSpec(name, category === '' ? undefined : category).spec.imageUrl;
  return image || undefined;
}

/**
 * The picture to show for a product. A real photo of it comes first, in the order given, skipping any that failed to
 * load. When there is none, the stand-in for its category is used (and skipped too if it fails). Nothing at all
 * is `null`: the caller shows its plain placeholder.
 */
export function choosePhoto({
  own,
  standIn,
  failed = [],
}: {
  own: readonly (string | undefined)[];
  standIn?: string;
  failed?: readonly string[];
}): PhotoChoice | null {
  const works = (uri: string | undefined): uri is string => Boolean(uri) && !failed.includes(uri as string);
  const real = own.find(works);
  if (real) return { uri: real, isStandIn: false };
  if (works(standIn)) return { uri: standIn, isStandIn: true };
  return null;
}
