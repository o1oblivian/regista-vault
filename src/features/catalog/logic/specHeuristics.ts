import type { AssetCategory, PersonalCategory } from '@/types/asset';

import { MODEL_CATALOG } from '../models/modelCatalog';
import { type ModelSpec } from '../models/modelTypes';
import { CATEGORY_DEFAULTS } from './categoryDefaults';
import { CATEGORY_KEYWORDS, CATEGORY_NAMES } from './categoryKeywords';
import { normalizeText } from './fuzzySearch';

export interface InferredSpec {
  spec: ModelSpec;
  /** One plain sentence on where the numbers came from, shown to the user. */
  basis: string;
}

interface BrandEntry {
  brand: string;
  normalized: string;
  models: ModelSpec[];
}

const BRANDS: readonly BrandEntry[] = Array.from(
  MODEL_CATALOG.reduce((map, model) => {
    const entry = map.get(model.brand) ?? { brand: model.brand, normalized: normalizeText(model.brand), models: [] };
    entry.models.push(model);
    return map.set(model.brand, entry);
  }, new Map<string, BrandEntry>()).values()
).sort((a, b) => b.normalized.length - a.normalized.length);

// "Audemars Piguet" before "Piguet"
function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[middle];
}

function detectCategory(text: string): { category: PersonalCategory; keyword: string } | undefined {
  const words = text.split(' ').filter(Boolean);
  const padded = ` ${text} `;
  for (const category of Object.keys(CATEGORY_KEYWORDS) as PersonalCategory[]) {
    const keyword = CATEGORY_KEYWORDS[category].find((cue) =>
      cue.includes(' ') ? padded.includes(` ${cue} `) : words.some((word) => word === cue || word === `${cue}s`)
    );
    if (keyword) return { category, keyword };
  }
  return undefined;
}

/** The category a piece of text points to, or undefined when it has no cue. Brand and fallback are not consulted. */
export function detectCategoryFromText(text: string): AssetCategory | undefined {
  return detectCategory(normalizeText(text))?.category;
}

function titleCase(text: string): string {
  if (text !== text.toLowerCase()) return text; // the user already capitalised it
  return text.replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
}

function slugify(text: string): string {
  return normalizeText(text).replace(/ /g, '-');
}

/** Rounds to the nearest 100 so an estimated price does not pretend to be exact. */
function roundPrice(value: number): number {
  return Math.round(value / 100) * 100;
}

/**
 * Builds a full model entry for a name that is not in the catalog. `categoryOverride` wins when the
 * user corrects the guess.
 */
export function inferSpec(query: string, categoryOverride?: AssetCategory): InferredSpec {
  const trimmed = query.trim().replace(/\s+/g, ' ');
  const normalized = normalizeText(trimmed);

  const brandMatch = BRANDS.find((entry) => ` ${normalized} `.includes(` ${entry.normalized} `));
  const keywordMatch = detectCategory(normalized);

  let category: AssetCategory;
  let reason: string;
  if (categoryOverride) {
    category = categoryOverride;
    reason = `Category set to ${CATEGORY_NAMES[categoryOverride]} by you`;
  } else if (keywordMatch) {
    category = keywordMatch.category;
    reason = `"${keywordMatch.keyword}" suggests ${CATEGORY_NAMES[keywordMatch.category]}`;
  } else if (brandMatch) {
    category = brandMatch.models[0].category;
    reason = `${brandMatch.brand} is known for ${CATEGORY_NAMES[category]}`;
  } else {
    category = 'tech';
    reason = 'No category cues found, so it defaults to tech. Change it below if that is wrong';
  }

  const defaults = CATEGORY_DEFAULTS[category];
  const sameBrand = brandMatch?.models.filter((model) => model.category === category) ?? [];

  const warrantyMonths = sameBrand.length > 0 ? Math.round(median(sameBrand.map((m) => m.warrantyMonths))) : defaults.warrantyMonths;
  const maintenanceSchedule = sameBrand.length > 0 ? sameBrand[0].maintenanceSchedule : defaults.maintenanceSchedule;
  const catalogPrices = MODEL_CATALOG.filter((model) => model.category === category).map((m) => m.estimatedPrice);
  // One catalog model says little about the price of a different product, so brand pricing needs two.
  const estimatedPrice =
    sameBrand.length >= 2 ? roundPrice(median(sameBrand.map((m) => m.estimatedPrice))) : roundPrice(median(catalogPrices));

  const brand = brandMatch ? brandMatch.brand : titleCase(trimmed.split(' ')[0] ?? '');
  const brandWordCount = brandMatch ? brandMatch.normalized.split(' ').length : 1;
  const remainder = trimmed.split(' ').slice(brandMatch ? brandWordCount : 1).join(' ');
  const modelName = titleCase(remainder === '' ? trimmed : remainder);
  const reference = trimmed.split(' ').find((word) => /\d/.test(word) && /[a-z0-9]/i.test(word));

  const brandNote =
    sameBrand.length > 0
      ? `warranty and service taken from ${brandMatch?.brand}'s ${sameBrand.length} catalog model${sameBrand.length === 1 ? '' : 's'}`
      : 'warranty and service from typical figures for this category';

  return {
    spec: {
      id: `custom-${slugify(trimmed) || 'item'}`,
      brand,
      modelName,
      category,
      defaultRefNumber: reference ?? 'Not specified',
      estimatedPrice: estimatedPrice || defaults.estimatedPrice,
      warrantyMonths,
      maintenanceSchedule,
      imageUrl: defaults.imageUrl,
      // The category's picture, not this product's: callers that can find the real photo replace it.
      ...(defaults.imageUrl ? { imageIsStandIn: true } : {}),
    },
    basis: `${reason}; ${brandNote}.`,
  };
}
