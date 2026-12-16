import type { AssetCategory, PersonalCategory } from '@/types/asset';

import { MODEL_CATALOG } from '../models/modelCatalog';
import { MODEL_IMAGES } from '../models/modelImages';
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

/** A catalog photo of this kind of thing, when one of the models is that kind. */
function kindImage(category: AssetCategory, keyword: string | undefined): string | undefined {
  if (!keyword) return undefined;
  const pictured = MODEL_CATALOG.find((model) => {
    if (model.category !== category || model.imageUrl === '') return false;
    const words = normalizeText(`${model.modelName} ${model.searchTerms ?? ''}`).split(' ').filter(Boolean);
    return words.includes(keyword);
  });
  return pictured?.imageUrl || undefined;
}

/** Words that really are a phone. Anything else must not fall through to the phone photo. */
const PHONE_WORDS = new Set(['phone', 'iphone', 'smartphone']);

/**
 * The stand-in for a short product word, matched on the word itself (any case).
 * This wins over the category default, so "TV" is a television and never the electronics phone photo.
 */
const STAND_IN_IMAGES: Readonly<Record<string, string>> = {
  tv: MODEL_IMAGES.television,
  television: MODEL_IMAGES.television,
  oled: MODEL_IMAGES.television,
  phone: MODEL_IMAGES.phone,
  iphone: MODEL_IMAGES.phone,
  smartphone: MODEL_IMAGES.phone,
  tablet: MODEL_IMAGES.laptopLight,
  ipad: MODEL_IMAGES.laptopLight,
  smartwatch: MODEL_IMAGES.diverBlack,
  fitbit: MODEL_IMAGES.diverBlack,
  laptop: MODEL_IMAGES.laptopDark,
  macbook: MODEL_IMAGES.laptopDark,
  notebook: MODEL_IMAGES.laptopDark,
  desktop: MODEL_IMAGES.laptopDark,
  imac: MODEL_IMAGES.laptopLight,
  monitor: MODEL_IMAGES.laptopLight,
  watch: MODEL_IMAGES.diverBlack,
  chronograph: MODEL_IMAGES.diverBlack,
  chronometer: MODEL_IMAGES.diverBlack,
  timepiece: MODEL_IMAGES.diverBlack,
  diver: MODEL_IMAGES.diverBlack,
  gmt: MODEL_IMAGES.diverBlack,
  wristwatch: MODEL_IMAGES.diverBlack,
  camera: MODEL_IMAGES.mirrorless,
  mirrorless: MODEL_IMAGES.mirrorless,
  dslr: MODEL_IMAGES.mirrorless,
  gopro: MODEL_IMAGES.filmCamera,
  lens: MODEL_IMAGES.mirrorless,
  drone: MODEL_IMAGES.mirrorless,
  headphones: MODEL_IMAGES.headphones,
  earbuds: MODEL_IMAGES.headphones,
  airpods: MODEL_IMAGES.headphones,
  speaker: MODEL_IMAGES.speakerSmart,
  soundbar: MODEL_IMAGES.speakerBookshelf,
  amplifier: MODEL_IMAGES.speakerBookshelf,
  turntable: MODEL_IMAGES.speakerBookshelf,
  subwoofer: MODEL_IMAGES.speakerBookshelf,
  microphone: MODEL_IMAGES.speakerSmart,
  coffee: MODEL_IMAGES.espresso,
  espresso: MODEL_IMAGES.espresso,
  grinder: MODEL_IMAGES.espresso,
  fridge: MODEL_IMAGES.fridgeKitchen,
  refrigerator: MODEL_IMAGES.fridgeKitchen,
  freezer: MODEL_IMAGES.fridgeKitchen,
  washer: MODEL_IMAGES.washer,
  washing: MODEL_IMAGES.washer,
  dryer: MODEL_IMAGES.washer,
  dishwasher: MODEL_IMAGES.washer,
  vacuum: MODEL_IMAGES.robotVacuum,
  blender: MODEL_IMAGES.standMixer,
  mixer: MODEL_IMAGES.standMixer,
  blendboss: MODEL_IMAGES.standMixer,
  blastboss: MODEL_IMAGES.standMixer,
  foodi: MODEL_IMAGES.standMixer,
  kettle: MODEL_IMAGES.espresso,
  toaster: MODEL_IMAGES.espresso,
  microwave: MODEL_IMAGES.espresso,
  airfryer: MODEL_IMAGES.espresso,
  fryer: MODEL_IMAGES.espresso,
  juicer: MODEL_IMAGES.standMixer,
  drill: MODEL_IMAGES.drillBlue,
  saw: MODEL_IMAGES.drillBlue,
  driver: MODEL_IMAGES.drillBlue,
  sander: MODEL_IMAGES.drillBlue,
  hammer: MODEL_IMAGES.drillWorkbench,
  console: MODEL_IMAGES.console,
  playstation: MODEL_IMAGES.console,
  xbox: MODEL_IMAGES.console,
  nintendo: MODEL_IMAGES.console,
  sofa: MODEL_IMAGES.sofaTan,
  couch: MODEL_IMAGES.sofaGrey,
  lounge: MODEL_IMAGES.sofaTan,
  armchair: MODEL_IMAGES.armchair,
  bag: MODEL_IMAGES.handbagBlack,
  handbag: MODEL_IMAGES.handbagBlackStructured,
  tote: MODEL_IMAGES.toteLeather,
  purse: MODEL_IMAGES.handbagBlack,
};

/** The picture for this word. A phone photo is used only when the word is a phone. */
function pictureFor(category: AssetCategory, keyword: string | undefined): string {
  const mapped = keyword ? STAND_IN_IMAGES[keyword] : undefined;
  if (mapped) return mapped;
  const catalog = kindImage(category, keyword);
  const fallback = catalog || CATEGORY_DEFAULTS[category].imageUrl;
  if (fallback === MODEL_IMAGES.phone && keyword && !PHONE_WORDS.has(keyword)) return '';
  return fallback;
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
  // The picture follows the word in the name ("TV", "fridge"), even when the category was set by hand.
  const keyword = keywordMatch?.keyword;
  const imageUrl = pictureFor(category, keyword);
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
      imageUrl,
      // A picture of the kind of product, not this exact one. Callers replace it when a real photo exists.
      ...(imageUrl ? { imageIsStandIn: true } : {}),
    },
    basis: `${reason}; ${brandNote}.`,
  };
}
