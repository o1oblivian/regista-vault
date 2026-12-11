import { MODEL_CATALOG, type MaintenanceSchedule, type ModelSpec } from '@/data/modelCatalog';
import { MODEL_IMAGES } from '@/data/modelImages';
import type { AssetCategory, PersonalCategory } from '@/types/asset';

import { normalizeText } from './fuzzySearch';

/**
 * "Auto-Fetch Specs" is a rule-based estimator, not a lookup: it never touches the network.
 * It reads the typed name for category cues and known brands, then fills warranty and service
 * defaults from category norms (or from the same brand's catalog models when there are any).
 */

interface CategoryDefaults {
  warrantyMonths: number;
  estimatedPrice: number;
  maintenanceSchedule: MaintenanceSchedule;
  imageUrl: string;
}

const IMG = MODEL_IMAGES;

/** No stock photo suits these, so the item shows the quiet placeholder until the owner adds their own. */
const NO_IMAGE = '';

const CATEGORY_DEFAULTS: Readonly<Record<AssetCategory, CategoryDefaults>> = {
  footwear: {
    warrantyMonths: 12,
    estimatedPrice: 400,
    maintenanceSchedule: { intervalDays: 365, taskName: 'Clean, condition and check the soles', estimatedCost: 40 },
    imageUrl: NO_IMAGE,
  },
  bags: {
    warrantyMonths: 24,
    estimatedPrice: 3500,
    maintenanceSchedule: { intervalDays: 365, taskName: 'Leather conditioning and inspection', estimatedCost: 150 },
    imageUrl: IMG.handbagBlack,
  },
  accessories: {
    warrantyMonths: 12,
    estimatedPrice: 150,
    maintenanceSchedule: { intervalDays: 365, taskName: 'Clean, condition and inspect', estimatedCost: 20 },
    imageUrl: NO_IMAGE,
  },
  watches: {
    warrantyMonths: 24,
    estimatedPrice: 6000,
    maintenanceSchedule: { intervalDays: 1825, taskName: 'Movement service and water-resistance test', estimatedCost: 650 },
    imageUrl: IMG.diverBlack,
  },
  jewellery: {
    warrantyMonths: 12,
    estimatedPrice: 3000,
    maintenanceSchedule: { intervalDays: 365, taskName: 'Professional clean and setting check', estimatedCost: 120 },
    imageUrl: NO_IMAGE,
  },
  tech: {
    warrantyMonths: 12,
    estimatedPrice: 1800,
    maintenanceSchedule: { intervalDays: 365, taskName: 'Battery and software health check', estimatedCost: 120 },
    imageUrl: IMG.laptopDark,
  },
  electronics: {
    warrantyMonths: 12,
    estimatedPrice: 1200,
    maintenanceSchedule: { intervalDays: 365, taskName: 'Battery health and software update check', estimatedCost: 0 },
    imageUrl: IMG.phone,
  },
  cameras: {
    warrantyMonths: 24,
    estimatedPrice: 2500,
    maintenanceSchedule: { intervalDays: 365, taskName: 'Sensor clean and firmware check', estimatedCost: 150 },
    imageUrl: IMG.mirrorless,
  },
  audio: {
    warrantyMonths: 24,
    estimatedPrice: 900,
    maintenanceSchedule: { intervalDays: 365, taskName: 'Clean, connections and firmware check', estimatedCost: 60 },
    imageUrl: IMG.speakerSmart,
  },
  machinery: {
    warrantyMonths: 36,
    estimatedPrice: 600,
    maintenanceSchedule: { intervalDays: 180, taskName: 'Service and wear-part inspection', estimatedCost: 120 },
    imageUrl: IMG.drillBlue,
  },
  appliances: {
    warrantyMonths: 24,
    estimatedPrice: 900,
    maintenanceSchedule: { intervalDays: 180, taskName: 'Descale and deep clean', estimatedCost: 90 },
    imageUrl: IMG.espresso,
  },
  mobility: {
    warrantyMonths: 24,
    estimatedPrice: 1800,
    maintenanceSchedule: { intervalDays: 180, taskName: 'Service and brake check', estimatedCost: 120 },
    imageUrl: NO_IMAGE,
  },
  fitness: {
    warrantyMonths: 24,
    estimatedPrice: 1500,
    maintenanceSchedule: { intervalDays: 180, taskName: 'Lubricate, tighten and inspect', estimatedCost: 90 },
    imageUrl: NO_IMAGE,
  },
  gaming: {
    warrantyMonths: 12,
    estimatedPrice: 700,
    maintenanceSchedule: { intervalDays: 365, taskName: 'Clean the vents and update the firmware', estimatedCost: 60 },
    imageUrl: IMG.console,
  },
  outdoor: {
    warrantyMonths: 12,
    estimatedPrice: 600,
    maintenanceSchedule: { intervalDays: 365, taskName: 'Inspect, clean and re-proof', estimatedCost: 60 },
    imageUrl: NO_IMAGE,
  },
  instruments: {
    warrantyMonths: 12,
    estimatedPrice: 1500,
    maintenanceSchedule: { intervalDays: 365, taskName: 'Set-up, tuning and inspection', estimatedCost: 150 },
    imageUrl: NO_IMAGE,
  },
  eyewear: {
    warrantyMonths: 12,
    estimatedPrice: 400,
    maintenanceSchedule: { intervalDays: 365, taskName: 'Frame adjustment and lens check', estimatedCost: 40 },
    imageUrl: NO_IMAGE,
  },
  furniture: {
    warrantyMonths: 24,
    estimatedPrice: 1800,
    maintenanceSchedule: { intervalDays: 365, taskName: 'Deep clean, conditioning and frame check', estimatedCost: 90 },
    imageUrl: IMG.sofaTan,
  },
  fragrance: {
    warrantyMonths: 12,
    estimatedPrice: 200,
    maintenanceSchedule: { intervalDays: 365, taskName: 'Check the seal and store it away from light', estimatedCost: 0 },
    imageUrl: NO_IMAGE,
  },
  apparel: {
    warrantyMonths: 12,
    estimatedPrice: 800,
    maintenanceSchedule: { intervalDays: 365, taskName: 'Clean and check the seams', estimatedCost: 40 },
    imageUrl: NO_IMAGE,
  },
  collectibles: {
    warrantyMonths: 12,
    estimatedPrice: 1000,
    maintenanceSchedule: { intervalDays: 365, taskName: 'Check the frame and the climate', estimatedCost: 0 },
    imageUrl: NO_IMAGE,
  },
  wine: {
    warrantyMonths: 12,
    estimatedPrice: 80,
    maintenanceSchedule: { intervalDays: 365, taskName: 'Check the cork and the storage temperature', estimatedCost: 0 },
    imageUrl: NO_IMAGE,
  },
  it: {
    warrantyMonths: 36,
    estimatedPrice: 2500,
    maintenanceSchedule: { intervalDays: 365, taskName: 'Firmware, patch and health check', estimatedCost: 150 },
    imageUrl: NO_IMAGE,
  },
  plant: {
    warrantyMonths: 24,
    estimatedPrice: 8000,
    maintenanceSchedule: { intervalDays: 180, taskName: 'Service, lubrication and safety check', estimatedCost: 400 },
    imageUrl: NO_IMAGE,
  },
  trades: {
    warrantyMonths: 24,
    estimatedPrice: 800,
    maintenanceSchedule: { intervalDays: 365, taskName: 'Test, tag and inspect', estimatedCost: 60 },
    imageUrl: NO_IMAGE,
  },
  vehicles: {
    warrantyMonths: 36,
    estimatedPrice: 45000,
    maintenanceSchedule: { intervalDays: 180, taskName: 'Scheduled service', estimatedCost: 450 },
    imageUrl: NO_IMAGE,
  },
  fitout: {
    warrantyMonths: 24,
    estimatedPrice: 900,
    maintenanceSchedule: { intervalDays: 365, taskName: 'Inspect and clean', estimatedCost: 60 },
    imageUrl: NO_IMAGE,
  },
  hospitality: {
    warrantyMonths: 12,
    estimatedPrice: 6000,
    maintenanceSchedule: { intervalDays: 180, taskName: 'Clean, descale and service', estimatedCost: 350 },
    imageUrl: NO_IMAGE,
  },
  retail: {
    warrantyMonths: 24,
    estimatedPrice: 900,
    maintenanceSchedule: { intervalDays: 365, taskName: 'Check and update', estimatedCost: 60 },
    imageUrl: NO_IMAGE,
  },
  studio: {
    warrantyMonths: 12,
    estimatedPrice: 3000,
    maintenanceSchedule: { intervalDays: 365, taskName: 'Clean and calibrate', estimatedCost: 150 },
    imageUrl: NO_IMAGE,
  },
  warehouse: {
    warrantyMonths: 12,
    estimatedPrice: 5000,
    maintenanceSchedule: { intervalDays: 180, taskName: 'Safety inspection', estimatedCost: 300 },
    imageUrl: NO_IMAGE,
  },
  security: {
    warrantyMonths: 24,
    estimatedPrice: 1500,
    maintenanceSchedule: { intervalDays: 365, taskName: 'System check', estimatedCost: 120 },
    imageUrl: NO_IMAGE,
  },
  facility: {
    warrantyMonths: 24,
    estimatedPrice: 3000,
    maintenanceSchedule: { intervalDays: 180, taskName: 'Filter and coil service', estimatedCost: 250 },
    imageUrl: NO_IMAGE,
  },
  clinical: {
    warrantyMonths: 24,
    estimatedPrice: 6000,
    maintenanceSchedule: { intervalDays: 365, taskName: 'Calibration and safety test', estimatedCost: 350 },
    imageUrl: NO_IMAGE,
  },
  telecom: {
    warrantyMonths: 24,
    estimatedPrice: 600,
    maintenanceSchedule: { intervalDays: 365, taskName: 'Battery and signal check', estimatedCost: 60 },
    imageUrl: NO_IMAGE,
  },
  testing: {
    warrantyMonths: 12,
    estimatedPrice: 2000,
    maintenanceSchedule: { intervalDays: 365, taskName: 'Calibration', estimatedCost: 250 },
    imageUrl: NO_IMAGE,
  },
};

/**
 * Words that point to a category. The first category with a match wins, so the specific ones come before the
 * broad ones: "Nintendo Switch" is gaming before "switch" can make it network gear.
 */
export const CATEGORY_KEYWORDS: Readonly<Record<PersonalCategory, readonly string[]>> = {
  // Before bags and tech, so a perfume is never filed as a bag or a gadget.
  fragrance: [
    'eau de parfum',
    'eau de toilette',
    'eau de cologne',
    'e d p',
    'e d t',
    'parfum',
    'perfume',
    'fragrance',
    'cologne',
    'extrait',
    'edp',
    'edt',
  ],
  footwear: ['sneaker', 'sneakers', 'shoe', 'shoes', 'boot', 'boots', 'loafer', 'loafers', 'trainer', 'trainers', 'sandal', 'sandals', 'heel', 'heels', 'jordan', 'jordans'],
  bags: ['bag', 'handbag', 'tote', 'purse', 'clutch', 'backpack', 'satchel', 'wallet', 'briefcase', 'luggage', 'suitcase'],
  // After bags and before watches, electronics and tech, so a phone case, a watch strap and a laptop sleeve are
  // accessories rather than the thing they hold.
  accessories: [
    'belt', 'scarf', 'scarves', 'hat', 'beanie', 'glove', 'gloves', 'tie', 'cufflink', 'cufflinks', 'keyring',
    'keychain', 'lanyard', 'strap', 'case', 'cover', 'sleeve', 'charger', 'cable', 'adapter', 'power bank',
    'powerbank', 'stylus',
  ],
  watches: ['watch', 'chronograph', 'chronometer', 'timepiece', 'diver', 'gmt', 'wristwatch'],
  jewellery: ['jewellery', 'jewelry', 'necklace', 'bracelet', 'earring', 'earrings', 'pendant', 'ring', 'diamond'],
  cameras: ['camera', 'mirrorless', 'dslr', 'lens', 'gopro', 'drone', 'binoculars', 'telescope', 'tripod'],
  gaming: ['console', 'playstation', 'xbox', 'nintendo', 'vr', 'oculus', 'quest', 'controller', 'gaming'],
  audio: ['headphones', 'earbuds', 'airpods', 'speaker', 'soundbar', 'amplifier', 'turntable', 'hifi', 'subwoofer', 'receiver', 'microphone'],
  eyewear: ['glasses', 'sunglasses', 'eyeglasses', 'spectacles', 'goggles'],
  instruments: ['guitar', 'piano', 'ukulele', 'violin', 'drum', 'drums', 'saxophone', 'trumpet', 'flute', 'cello', 'synthesizer', 'synth'],
  mobility: ['bike', 'bicycle', 'ebike', 'scooter', 'skateboard', 'unicycle', 'hoverboard'],
  fitness: ['treadmill', 'dumbbell', 'dumbbells', 'kettlebell', 'barbell', 'rower', 'rowing', 'bench', 'peloton', 'elliptical', 'weights'],
  outdoor: ['tent', 'camping', 'kayak', 'surfboard', 'snowboard', 'ski', 'skis', 'golf', 'fishing', 'paddleboard', 'hiking', 'canoe', 'racquet', 'racket'],
  // Devices that carry an IMEI or a serial number and are not computers. Before tech, so a phone is not tech.
  electronics: [
    'phone', 'iphone', 'smartphone', 'tablet', 'ipad', 'smartwatch', 'tv', 'television', 'oled', 'projector',
    'kindle', 'ereader', 'e reader', 'fitbit',
  ],
  tech: [
    'laptop', 'macbook', 'notebook', 'desktop', 'imac', 'workstation', 'monitor', 'router', 'switch', 'printer',
    'scanner', 'modem', 'nas', 'firewall', 'ups', 'copier',
  ],
  appliances: [
    'coffee', 'espresso', 'fridge', 'refrigerator', 'freezer', 'washer', 'washing', 'dryer', 'dishwasher',
    'vacuum', 'oven', 'cooktop', 'blender', 'mixer', 'kettle', 'toaster', 'microwave', 'purifier',
    'humidifier', 'airfryer', 'fryer', 'cooker', 'grinder', 'juicer', 'appliance',
    'blastboss', 'blendboss', 'foodi', 'nutribullet', 'thermomix',
  ],
  machinery: [
    'drill', 'saw', 'generator', 'mower', 'driver', 'sander', 'chainsaw', 'compressor', 'wrench', 'impact',
    'hammer', 'welder', 'trimmer', 'blower', 'jigsaw', 'planer', 'multitool', 'inverter', 'van', 'ute',
    'trailer', 'forklift', 'truck',
  ],
  furniture: [
    'sofa', 'couch', 'lounge', 'armchair', 'recliner', 'ottoman', 'sectional', 'sideboard', 'bookshelf',
    'wardrobe', 'dresser', 'desk', 'table', 'chair', 'stool', 'bed', 'mattress', 'bedframe', 'cabinet',
  ],
  // Last, so "wine fridge" is an appliance, "dress shoes" are footwear and "dress watch" is a watch.
  apparel: ['jacket', 'coat', 'overcoat', 'blazer', 'suit', 'dress', 'jumper', 'sweater', 'hoodie', 'jeans', 'trousers', 'knitwear', 'cashmere'],
  collectibles: ['painting', 'sculpture', 'artwork', 'lithograph', 'figurine', 'memorabilia', 'collectible', 'collectable', 'trading card'],
  wine: ['wine', 'champagne', 'prosecco', 'whisky', 'whiskey', 'bourbon', 'cognac', 'brandy', 'vodka', 'gin', 'rum', 'tequila', 'liqueur'],
};

const CATEGORY_NAMES: Readonly<Record<AssetCategory, string>> = {
  footwear: 'footwear',
  bags: 'bags and leather goods',
  accessories: 'accessories',
  watches: 'watches',
  jewellery: 'jewellery and valuables',
  tech: 'tech and computing',
  electronics: 'electronics and devices',
  cameras: 'cameras and optics',
  audio: 'audio and hi-fi',
  machinery: 'machinery and tools',
  appliances: 'kitchen and home appliances',
  mobility: 'bikes and personal mobility',
  fitness: 'fitness equipment',
  gaming: 'gaming and VR',
  outdoor: 'outdoor and sports gear',
  instruments: 'musical instruments',
  eyewear: 'eyewear',
  furniture: 'furniture and workspace',
  fragrance: 'fragrance',
  apparel: 'luxury apparel',
  collectibles: 'art and collectibles',
  wine: 'wine and spirits',
  it: 'IT and enterprise computing',
  plant: 'machinery and workshop plant',
  trades: 'trades and field equipment',
  vehicles: 'fleet and commercial vehicles',
  fitout: 'office and boardroom fit-out',
  hospitality: 'commercial kitchen and hospitality',
  retail: 'retail and point-of-sale gear',
  studio: 'studio, audio and production gear',
  warehouse: 'warehouse and logistics equipment',
  security: 'security and facility access',
  facility: 'cleaning and facility care',
  clinical: 'medical and clinic equipment',
  telecom: 'telecom and two-way comms',
  testing: 'instruments and precision testing',
};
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
).sort((a, b) => b.normalized.length - a.normalized.length); // "Audemars Piguet" before "Piguet"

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
