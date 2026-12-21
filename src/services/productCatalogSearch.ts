/**
 * Live product search with no API key and no built-in product or brand lists.
 *
 * Two retail search-suggestion feeds say what people are shopping for right now, so a new model shows up the day
 * it is popular. Open Products Facts adds barcodes, photos and brands for the products it has catalogued. Everything
 * is read from those responses: nothing here names a product or a brand.
 *
 * The shopping feed does not correct typing, so when a search finds nothing, Google's everyday suggestions are asked
 * how the words are spelt ("goodwee inverter" is "goodwe inverter") and the search is run once more with that.
 *
 * A photo is shown only when it is of the product. Open Products Facts photos are of the catalogued item itself.
 * For the rest, a Wikipedia page thumbnail is used when the page's title is that product (or its product family,
 * as with "IPhone 17 Pro" for "iPhone 17 Pro Max"). The Add flow then looks harder for the one product it is about
 * (`findProductPhoto`): Wikipedia, Wikimedia Commons and DuckDuckGo image results are kept only when their title
 * carries the product's words, and a picture is used only after it has been fetched and checked (it loads, is a
 * JPEG, PNG or WebP of a sensible size and shape). When nothing passes there is no photo here, and the app shows a
 * labelled stand-in picture of the kind of product instead.
 *
 * This file imports nothing so the app and the `lookup-product` Edge Function (Deno) can both use it.
 */

export class CatalogSearchError extends Error {
  readonly reason: 'offline' | 'timeout' | 'unavailable';

  constructor(reason: 'offline' | 'timeout' | 'unavailable', message: string) {
    super(message);
    this.name = 'CatalogSearchError';
    this.reason = reason;
  }
}

export interface CatalogProduct {
  id: string;
  title: string;
  brand: string;
  model: string;
  categoryPath: string;
  imageUrl?: string;
  description?: string;
  /** A Regista category id, present when the title names a kind of product. */
  category?: string;
  /** The usual warranty for that category, in months. */
  warrantyMonths?: number;
}

type FetchLike = (url: string, init?: { signal?: AbortSignal; headers?: Record<string, string> }) => Promise<FetchResponse>;

interface FetchResponse {
  ok: boolean;
  status: number;
  json: () => Promise<unknown>;
  /** A real response has these; the photo lookup needs them to read a page and to check a picture. */
  text?: () => Promise<string>;
  arrayBuffer?: () => Promise<ArrayBuffer>;
  headers?: { get: (name: string) => string | null };
}

/** Each live endpoint gets this long before the search moves on without it. */
export const CATALOG_TIMEOUT_MS = 5_000;
const MAX_RESULTS = 12;
const MAX_SUGGESTIONS = 8;
const MAX_NAME_LENGTH = 80;
const MAX_NAME_WORDS = 8;
const USER_AGENT = 'Regista/1.0 (product catalog search)';

// ---------------------------------------------------------------------------------------------------------------
// Text helpers
// ---------------------------------------------------------------------------------------------------------------

function text(value: unknown): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
}

/** Lower case, no accents, single spaces. */
function fold(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function wordsOf(value: string): string[] {
  return fold(value).split(/[^a-z0-9]+/).filter(Boolean);
}

// ---------------------------------------------------------------------------------------------------------------
// Query hygiene: keep product names, drop everything else people search for
// ---------------------------------------------------------------------------------------------------------------

/** Words that make a suggestion about something other than the product itself. */
const INTENT_WORDS = [
  'price', 'prices', 'pricing', 'cost', 'review', 'reviews', 'rating', 'ratings', 'vs', 'versus', 'compare',
  'comparison', 'login', 'log in', 'sign in', 'sign up', 'account', 'support', 'contact', 'customer service',
  'service', 'centre', 'center', 'manual', 'tutorial', 'how', 'what', 'why', 'when', 'where', 'who', 'download',
  'app', 'apps', 'release date', 'rumor', 'rumors', 'rumour', 'rumours', 'leak', 'leaks', 'news', 'near me',
  'nearby', 'deal', 'deals', 'sale', 'coupon', 'coupons', 'discount', 'offer', 'offers', 'cheap', 'cheapest',
  'best', 'buy', 'shop', 'store', 'online', 'used', 'second hand', 'refurbished', 'problem', 'problems', 'issue',
  'issues', 'error', 'errors', 'fix', 'repair', 'repairs', 'troubleshooting', 'not working', 'warranty', 'unlock',
  'unlocked', 'sim free', 'install', 'installs', 'installer', 'installers', 'installation', 'installations',
  'wallpaper', 'wallpapers', 'ringtone', 'ringtones', 'specs', 'specifications', 'youtube', 'reddit', 'under',
  'below', 'around', 'for',
];
const INTENT = new RegExp(`\\b(?:${INTENT_WORDS.join('|')})\\b`);
const QUESTION_START = /^(?:is|are|can|does|do|should|will)\b/;

/** Things sold alongside a product. They are dropped unless the person typed one of these words. */
const ACCESSORY_WORDS = new Set([
  'case', 'cases', 'cover', 'covers', 'charger', 'chargers', 'charging', 'cable', 'cables', 'cord', 'cords',
  'adapter', 'adapters', 'adaptor', 'adaptors', 'remote', 'remotes', 'bracket', 'brackets', 'mount', 'mounts',
  'battery', 'batteries', 'protector', 'protectors', 'strap', 'straps', 'sleeve', 'sleeves', 'holder', 'holders',
  'dock', 'bit', 'bits', 'replacement', 'accessory', 'accessories', 'skin', 'skins', 'sticker', 'stickers',
  'part', 'parts', 'spare', 'spares', 'refill', 'refills', 'dongle', 'dongles',
]);
/** "remote control" and "drill bit set" end in a joiner; the accessory word sits just before it. */
const ACCESSORY_JOINERS = new Set(['set', 'kit', 'pack', 'bundle', 'control']);
/**
 * Nouns that only ever name something sold for a product ("magnetic case clear", "privacy screen protector"), so
 * they mark an accessory wherever they sit. Words such as "battery" or "charging" are left out: "battery drill".
 */
const ACCESSORY_ANYWHERE = new Set([
  'case', 'cases', 'cover', 'covers', 'protector', 'protectors', 'sleeve', 'sleeves', 'strap', 'straps', 'sticker',
  'stickers', 'skin', 'skins', 'holder', 'holders', 'bracket', 'brackets', 'replacement', 'accessory', 'accessories',
  'refill', 'refills',
]);

function isAccessory(words: readonly string[]): boolean {
  const last = words[words.length - 1] ?? '';
  const before = words[words.length - 2] ?? '';
  if (words.some((word) => ACCESSORY_ANYWHERE.has(word))) return true;
  return ACCESSORY_WORDS.has(last) || (ACCESSORY_JOINERS.has(last) && ACCESSORY_WORDS.has(before));
}

/**
 * True when `raw` reads like the name of a product or a model. Questions, prices, reviews, support pages, log-ins,
 * accessories and the search engines' glued-together duplicates are not product names.
 */
export function isProductName(raw: string, query: string, anyLength = false): boolean {
  const name = fold(raw);
  const wanted = fold(query);
  // Long descriptive titles are not shown as names, but they still say what kind of product something is.
  if (name === '' || (!anyLength && name.length > MAX_NAME_LENGTH)) return false;
  const words = wordsOf(name);
  if (words.length === 0 || (!anyLength && words.length > MAX_NAME_WORDS)) return false;
  if (/[?!@#$%]|https?:|www\.|\.(?:com|net|org|io)\b|\s\+\s/.test(name)) return false;
  if (INTENT.test(name)) return false;
  const opening = QUESTION_START.exec(name)?.[0];
  if (opening && !wanted.startsWith(opening)) return false;
  // "lg television oled-displaylg television oled-display": the whole query appears twice.
  if (wanted.length >= 3 && name.split(wanted).length - 1 >= 2) return false;
  const typedAccessory = wordsOf(query).some((word) => ACCESSORY_WORDS.has(word));
  return typedAccessory || !isAccessory(words);
}

/** The share of the typed words that the candidate starts with, so "iphon" still matches "iphone 17". */
function coverage(queryWords: readonly string[], candidate: readonly string[]): number {
  if (queryWords.length === 0) return 1;
  const hits = queryWords.filter((word) => candidate.some((other) => other.startsWith(word))).length;
  return hits / queryWords.length;
}

// ---------------------------------------------------------------------------------------------------------------
// Category and warranty from the kind of product the title names
// ---------------------------------------------------------------------------------------------------------------

export interface ProductTypeRule {
  category: string;
  /** Matches the Regista category's usual warranty, so the Add form and this search agree. */
  warrantyMonths: number;
  /** Product-type nouns in singular form. A plural matches too. */
  words: readonly string[];
  /** Word endings such as "phone", which cover compounds like "smartphone" and "iphone". */
  suffixes?: readonly string[];
}

/**
 * Kinds of product, not products. The first rule with a word in the title wins, so narrower kinds come before
 * broader ones: a gaming laptop is gaming gear and a coffee grinder is an appliance.
 */
export const PRODUCT_TYPE_RULES: readonly ProductTypeRule[] = [
  { category: 'fragrance', warrantyMonths: 12, words: ['perfume', 'fragrance', 'cologne', 'parfum'] },
  { category: 'footwear', warrantyMonths: 12, words: ['sneaker', 'shoe', 'boot', 'loafer', 'trainer', 'sandal'] },
  // Before the thing they hold, so a phone case, a watch band and a camera strap are not filed as the device.
  {
    category: 'accessories',
    warrantyMonths: 12,
    words: ['case', 'cover', 'sleeve', 'charger', 'cable', 'adapter', 'powerbank', 'belt', 'wallet', 'scarf', 'beanie', 'glove', 'strap', 'band', 'cufflink', 'keyring', 'lanyard'],
  },
  { category: 'watches', warrantyMonths: 24, words: ['watch', 'chronograph', 'timepiece', 'wristwatch'] },
  {
    category: 'cameras',
    warrantyMonths: 24,
    words: ['camera', 'lens', 'dslr', 'mirrorless', 'camcorder', 'drone', 'binocular', 'telescope', 'tripod'],
  },
  {
    category: 'audio',
    warrantyMonths: 24,
    words: ['headphone', 'earphone', 'earbud', 'speaker', 'soundbar', 'amplifier', 'subwoofer', 'turntable', 'microphone', 'receiver'],
  },
  { category: 'gaming', warrantyMonths: 12, words: ['console', 'gamepad', 'joystick', 'gaming'] },
  {
    category: 'instruments',
    warrantyMonths: 12,
    words: ['guitar', 'piano', 'ukulele', 'violin', 'saxophone', 'trumpet', 'flute', 'synthesizer'],
  },
  { category: 'eyewear', warrantyMonths: 12, words: ['sunglass', 'eyeglass', 'spectacle', 'goggle'] },
  { category: 'mobility', warrantyMonths: 24, words: ['bike', 'bicycle', 'ebike', 'scooter', 'skateboard', 'hoverboard'] },
  { category: 'fitness', warrantyMonths: 24, words: ['treadmill', 'dumbbell', 'kettlebell', 'barbell', 'rower', 'elliptical'] },
  {
    category: 'electronics',
    warrantyMonths: 12,
    words: ['smartphone', 'tablet', 'projector', 'smartwatch', 'ereader', 'kindle'],
    suffixes: ['phone'],
  },
  {
    category: 'tech',
    warrantyMonths: 12,
    words: ['laptop', 'notebook', 'chromebook', 'desktop', 'monitor', 'router', 'printer', 'scanner', 'computer'],
  },
  {
    category: 'appliances',
    warrantyMonths: 24,
    words: [
      'fridge', 'refrigerator', 'freezer', 'washer', 'washing', 'dryer', 'dishwasher', 'vacuum', 'oven', 'cooktop',
      'blender', 'mixer', 'kettle', 'toaster', 'microwave', 'purifier', 'humidifier', 'dehumidifier', 'fryer',
      'airfryer', 'cooker', 'juicer', 'coffee', 'espresso', 'appliance',
      'tv', 'television', 'oled', 'qled', 'bravia',
    ],
  },
  {
    category: 'cars',
    warrantyMonths: 36,
    words: ['car', 'ute', 'van', 'truck', 'trailer', 'motorcycle', 'motorbike', 'forklift', 'sedan', 'suv', 'pickup'],
  },
  {
    category: 'garden',
    warrantyMonths: 24,
    words: ['mower', 'lawnmower', 'generator', 'solar'],
  },
  {
    category: 'machinery',
    warrantyMonths: 36,
    words: [
      'drill', 'driver', 'saw', 'chainsaw', 'sander', 'grinder', 'wrench', 'hammer', 'welder', 'trimmer',
      'blower', 'jigsaw', 'planer', 'compressor', 'multitool',
    ],
  },
  // After garden, so a solar watch is still a watch and an inverter without a generator stays household equipment.
  { category: 'appliances', warrantyMonths: 24, words: ['inverter'] },
  {
    category: 'furniture',
    warrantyMonths: 24,
    words: [
      'sofa', 'couch', 'armchair', 'recliner', 'ottoman', 'wardrobe', 'dresser', 'desk', 'chair', 'stool', 'bed',
      'mattress', 'bookshelf', 'cabinet', 'table',
    ],
  },
  // Last, so a wine fridge is an appliance and a dress watch is a watch.
  {
    category: 'apparel',
    warrantyMonths: 12,
    words: ['jacket', 'coat', 'overcoat', 'blazer', 'suit', 'dress', 'jumper', 'sweater', 'hoodie', 'jean', 'trouser', 'knitwear'],
  },
  {
    category: 'collectibles',
    warrantyMonths: 12,
    words: ['painting', 'sculpture', 'artwork', 'lithograph', 'figurine', 'memorabilia', 'collectible', 'collectable'],
  },
  {
    category: 'wine',
    warrantyMonths: 12,
    words: ['wine', 'champagne', 'prosecco', 'whisky', 'whiskey', 'bourbon', 'cognac', 'brandy', 'vodka', 'gin', 'rum', 'tequila', 'liqueur'],
  },
];

function isWord(token: string, word: string): boolean {
  return token === word || token === `${word}s` || token === `${word}es`;
}

/**
 * The category and usual warranty for the kind of product a name describes, or null when the name holds no
 * product-type word (a bare model such as "wh-1000xm6" says nothing about what it is).
 */
export function inferCatalogCategory(value: string): { category: string; warrantyMonths: number } | null {
  const tokens = wordsOf(value);
  // Apple TV and Fire TV are streaming boxes. The bare word "tv" is the television.
  const streamingBox = tokens.some((token, index) => token === 'tv' && (tokens[index - 1] === 'apple' || tokens[index - 1] === 'fire'));
  if (streamingBox) return { category: 'electronics', warrantyMonths: 12 };
  for (const rule of PRODUCT_TYPE_RULES) {
    const hit = tokens.some(
      (token) =>
        rule.words.some((word) => isWord(token, word)) ||
        (rule.suffixes ?? []).some((suffix) => token.endsWith(suffix) || token.endsWith(`${suffix}s`))
    );
    if (hit) return { category: rule.category, warrantyMonths: rule.warrantyMonths };
  }
  return null;
}

function categoryFields(value: string): Pick<CatalogProduct, 'category' | 'warrantyMonths'> {
  const found = inferCatalogCategory(value);
  return found ? { category: found.category, warrantyMonths: found.warrantyMonths } : {};
}

// ---------------------------------------------------------------------------------------------------------------
// Reading the endpoints
// ---------------------------------------------------------------------------------------------------------------

/**
 * Search suggestions from either feed: the Firefox-style array `[query, [suggestion, ...]]` or the
 * `{ suggestions: [{ value }] }` object. Anything else is an empty list.
 */
export function parseSuggestions(body: unknown): string[] {
  if (Array.isArray(body)) {
    const list: unknown = body[1];
    return Array.isArray(list) ? list.map(text).filter(Boolean) : [];
  }
  const list = (body as { suggestions?: unknown } | null)?.suggestions;
  if (!Array.isArray(list)) return [];
  return list.map((entry) => text((entry as { value?: unknown } | null)?.value)).filter(Boolean);
}

function httpsImage(url: string): string | undefined {
  if (!/^https:\/\//i.test(url)) return undefined;
  return /logo|\.svg|flag_of|icon|map/i.test(url) ? undefined : url;
}

const LEGAL_SUFFIX = /[\s,]+(?:inc|ltd|llc|gmbh|corp|corporation|co|company|plc|ag|sa|bv)\.?$/i;

function firstBrand(brands: string): string {
  return (brands.split(',')[0] ?? '').replace(LEGAL_SUFFIX, '').trim();
}

function modelAfterBrand(title: string, brand: string): string {
  if (brand === '' || !fold(title).startsWith(`${fold(brand)} `)) return '';
  return title.slice(brand.length).replace(/^[\s\-:,]+/, '').trim();
}

/** Open Products Facts name search: real catalogued products with a barcode. */
export function parseOpenProducts(body: unknown, query = ''): CatalogProduct[] {
  const products = (body as { products?: unknown } | null)?.products;
  if (!Array.isArray(products)) return [];

  const queryWords = wordsOf(query);
  const found: CatalogProduct[] = [];
  for (const raw of products) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Record<string, unknown>;
    const title = text(item.product_name_en) || text(item.product_name);
    if (title === '') continue;
    const brand = firstBrand(text(item.brands));
    if (brand !== '' && fold(title) === fold(brand)) continue;
    const categories = text(item.categories);
    if (query !== '') {
      if (!isProductName(title, query)) continue;
      // The catalog matches words anywhere, so insist that every typed word shows up in the product.
      if (coverage(queryWords, wordsOf(`${brand} ${title} ${categories}`)) < 1) continue;
    }
    const imageUrl = httpsImage(text(item.image_front_url) || text(item.image_url));
    const code = text(item.code);
    found.push({
      id: code || `opf:${fold(title).replace(/ /g, '-')}`,
      title,
      brand,
      model: modelAfterBrand(title, brand),
      categoryPath: (categories.split(',')[0] ?? '').replace(/^[a-z]{2}:/i, '').trim(),
      ...(imageUrl ? { imageUrl } : {}),
      ...categoryFields(`${title} ${categories}`),
    });
  }
  return found;
}

// ---------------------------------------------------------------------------------------------------------------
// Photos: of the product, or none
// ---------------------------------------------------------------------------------------------------------------

export interface PagePhoto {
  /** The article's title, such as "IPhone 17 Pro". */
  title: string;
  imageUrl: string;
}

/**
 * Not a picture of a product: a logo, wordmark, icon, flag or map file. A `.svg.png` thumbnail is fine, since that
 * is how Wikipedia serves its vector artwork of a phone or a console.
 */
const NOT_A_PHOTO = /(?:^|[/_%.-])(?:logo|wordmark|flag_of|icon|symbol|coat_of_arms|map)(?:[_%.-]|$)/i;

function pageThumbnail(url: string): string | undefined {
  return /^https:\/\//i.test(url) && !NOT_A_PHOTO.test(url) ? url : undefined;
}

/** Page thumbnails from a Wikipedia `generator=search&prop=pageimages` answer, best match first. */
export function parsePagePhotos(body: unknown): PagePhoto[] {
  const pages = (body as { query?: { pages?: unknown } } | null)?.query?.pages;
  if (!pages || typeof pages !== 'object') return [];
  const found: { title: string; imageUrl: string; index: number }[] = [];
  for (const raw of Object.values(pages as Record<string, unknown>)) {
    if (!raw || typeof raw !== 'object') continue;
    const page = raw as { title?: unknown; index?: unknown; thumbnail?: { source?: unknown } | null };
    const title = text(page.title);
    const imageUrl = pageThumbnail(text(page.thumbnail?.source));
    if (title !== '' && imageUrl) found.push({ title, imageUrl, index: typeof page.index === 'number' ? page.index : 99 });
  }
  return found.sort((a, b) => a.index - b.index).map(({ title, imageUrl }) => ({ title, imageUrl }));
}

/** "256GB", "55inch": a size or a capacity, which a page about the product family does not repeat. */
const CAPACITY_WORD = /^\d+(?:gb|tb|mb|inch|in|mm|cm|hz|w|l)$/;

/**
 * The photo of the page that is about this product, or undefined. A page counts only when
 *  - its title has two or more words, and every one of them is in the product's name (the page says no more than
 *    the product does, so "iPhone 17 Pro" is not used for "iPhone 17");
 *  - it carries every model number in the name ("17" for "iPhone 17 Pro Max"); and
 *  - it covers at least three quarters of the name, ignoring a maker the page title leaves out and capacities.
 * The longest qualifying page wins. A fridge is never shown the photo of a "Smart refrigerator" article.
 */
export function photoFor(title: string, photos: readonly PagePhoto[]): string | undefined {
  const product = wordsOf(title);
  const significant = product.filter((word) => !CAPACITY_WORD.test(word));
  const numbers = significant.filter((word) => /\d/.test(word));
  let best: { imageUrl: string; size: number } | undefined;
  for (const photo of photos) {
    const page = wordsOf(photo.title);
    if (page.length < 2 || !page.every((word) => product.includes(word))) continue;
    if (!numbers.every((word) => page.includes(word))) continue;
    const lead = significant[0];
    const compared = lead !== undefined && !page.includes(lead) ? significant.slice(1) : significant;
    if (compared.length === 0 || page.length / compared.length < 0.75) continue;
    if (!best || page.length > best.size) best = { imageUrl: photo.imageUrl, size: page.length };
  }
  return best?.imageUrl;
}

// ---------------------------------------------------------------------------------------------------------------
// Turning suggestions into products
// ---------------------------------------------------------------------------------------------------------------

/**
 * A model name such as "denon perl pro" holds no product-type word, but the feeds' longer suggestions for the same
 * name do ("denon perl pro earbuds", "denon perl pro true wireless headphones"). The kind those longer suggestions
 * name most often wins, and only when at least two agree and no other kind ties. Accessories, comparisons and
 * questions do not vote.
 */
function neighbourKind(
  name: string,
  lists: readonly (readonly string[])[]
): { category: string; warrantyMonths: number } | null {
  const votes = new Map<string, { count: number; warrantyMonths: number }>();
  const seen = new Set<string>();
  for (const list of lists) {
    for (const raw of list) {
      const longer = fold(raw);
      if (seen.has(longer) || !longer.startsWith(`${name} `) || !isProductName(longer, name, true)) continue;
      seen.add(longer);
      const kind = inferCatalogCategory(longer.slice(name.length + 1));
      if (!kind) continue;
      const tally = votes.get(kind.category) ?? { count: 0, warrantyMonths: kind.warrantyMonths };
      votes.set(kind.category, { ...tally, count: tally.count + 1 });
    }
  }
  const ranked = [...votes.entries()].sort((a, b) => b[1].count - a[1].count);
  const [top, runnerUp] = ranked;
  if (!top || top[1].count < 2 || (runnerUp && runnerUp[1].count === top[1].count)) return null;
  return { category: top[0], warrantyMonths: top[1].warrantyMonths };
}

/**
 * Cleans each feed's suggestions, then orders them by agreement: a name that both feeds offer, or that one feed
 * ranks highly, comes first. Echoes of the query itself are not product names.
 */
export function rankSuggestions(lists: readonly (readonly string[])[], query: string): string[] {
  const queryWords = wordsOf(query);
  const wanted = fold(query);
  const scores = new Map<string, number>();
  const firstSeen: string[] = [];

  for (const list of lists) {
    list.forEach((raw, position) => {
      const name = fold(raw);
      if (name === wanted || !isProductName(name, query)) return;
      if (!scores.has(name)) firstSeen.push(name);
      scores.set(name, (scores.get(name) ?? 0) + 1 / (position + 3));
    });
  }

  // Completions continue what was typed. "Casetify iPhone 17 Pro Max" only contains it, and is a case.
  const lead = queryWords[0] ?? '';
  const completions = firstSeen.filter(
    (name) => coverage(queryWords, wordsOf(name)) >= 0.5 && (wordsOf(name)[0] ?? '').startsWith(lead)
  );
  // A mistyped query ("iphne") is corrected by the feeds, so fall back to looser matches, then to every clean name.
  const relevant = completions.length > 0 ? completions : firstSeen.filter((name) => coverage(queryWords, wordsOf(name)) >= 0.5);
  const pool = relevant.length > 0 ? relevant : firstSeen;
  return pool
    .map((name, index) => ({ name, index, score: scores.get(name) ?? 0 }))
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, MAX_SUGGESTIONS)
    .map((entry) => entry.name);
}

/** Capitalisation seen on live data: what the person typed, and camel-case names such as "iPhone" from the catalog. */
function casingFrom(query: string, catalog: readonly CatalogProduct[]): Map<string, string> {
  const casing = new Map<string, string>();
  const note = (word: string) => {
    const key = fold(word);
    if (key !== '' && /[A-Z]/.test(word) && !casing.has(key)) casing.set(key, word);
  };
  query.split(/\s+/).forEach(note);
  for (const product of catalog) {
    for (const word of `${product.brand} ${product.title}`.split(/\s+/)) {
      if (/[a-z][A-Z]/.test(word)) note(word);
    }
  }
  return casing;
}

/** "lg" -> "LG", "s25" -> "S25", "55" -> "55", "pro" -> "Pro", unless live data showed another spelling. */
function readableWord(word: string, casing: ReadonlyMap<string, string>): string {
  const known = casing.get(word);
  if (known) return known;
  if (/[a-z]/.test(word) && /\d/.test(word)) return word.toUpperCase();
  if (/^[a-z]{1,4}$/.test(word) && !/[aeiouy]/.test(word)) return word.toUpperCase();
  if (/^[a-z]/.test(word)) return word.charAt(0).toUpperCase() + word.slice(1);
  return word;
}

function readableName(name: string, casing: ReadonlyMap<string, string>): string {
  return name
    .split(' ')
    .map((word) => readableWord(word, casing))
    .join(' ');
}

/** Normalises "Apple Inc." and "apple" to the same key, so a brand the catalog knows can be matched in a suggestion. */
function brandKey(brand: string): string {
  return fold(brand.replace(LEGAL_SUFFIX, ''));
}

/** Brand + title as one comparable string, for matching a catalogued product to a suggestion. */
export function catalogIdentity(title: string, brand: string): string {
  const name = title.toLowerCase().replace(/[\s-]+/g, ' ').trim();
  const maker = brand.toLowerCase().trim();
  return !maker || name === maker || name.startsWith(`${maker} `) ? name : `${maker} ${name}`;
}

/** One row per title. A barcode id, a brand, or a photo wins over another hit of the same name. */
export function dedupeCatalogProducts(products: readonly CatalogProduct[]): CatalogProduct[] {
  const rank = (product: CatalogProduct) =>
    (/^\d{8,14}$/.test(product.id) ? 4 : 0) + (product.brand ? 2 : 0) + (product.imageUrl ? 1 : 0) + (product.category ? 1 : 0);
  const chosen = new Map<string, CatalogProduct>();
  const order: string[] = [];
  for (const product of products) {
    const key = catalogIdentity(product.title, product.brand);
    if (key === '') continue;
    const current = chosen.get(key);
    if (!current) {
      chosen.set(key, product);
      order.push(key);
    } else if (rank(product) > rank(current)) {
      chosen.set(key, product);
    }
  }
  return order.map((key) => chosen.get(key) as CatalogProduct);
}

/**
 * Suggestions first (what is current), each upgraded to the catalogued product when Open Products Facts has the
 * same name, then the remaining catalogued products. The brand comes from the catalog's own brand field.
 */
export function buildCatalogResults(input: {
  query: string;
  suggestionLists: readonly (readonly string[])[];
  catalog: readonly CatalogProduct[];
  /** Page thumbnails to use for products that have no photo of their own. */
  photos?: readonly PagePhoto[];
}): CatalogProduct[] {
  const { query, suggestionLists, catalog, photos = [] } = input;
  const casing = casingFrom(query, catalog);
  const brands = [...new Set(catalog.map((product) => product.brand).filter(Boolean))].sort((a, b) => b.length - a.length);

  const byName = new Map<string, CatalogProduct>();
  for (const product of catalog) {
    for (const key of [fold(product.title), fold(catalogIdentity(product.title, product.brand))]) {
      if (!byName.has(key)) byName.set(key, product);
    }
  }

  const used = new Set<CatalogProduct>();
  const rows: CatalogProduct[] = [];
  for (const name of rankSuggestions(suggestionLists, query)) {
    const catalogued = byName.get(name);
    if (catalogued) {
      used.add(catalogued);
      rows.push(catalogued);
      continue;
    }
    const brand = brands.find((candidate) => name.startsWith(`${brandKey(candidate)} `)) ?? '';
    const title = readableName(name, casing);
    const kind = inferCatalogCategory(name) ?? neighbourKind(name, suggestionLists);
    rows.push({
      id: `suggest:${name.replace(/ /g, '-')}`,
      title,
      brand,
      model: brand ? readableName(name.slice(brandKey(brand).length + 1), casing) : '',
      categoryPath: '',
      ...(kind ? { category: kind.category, warrantyMonths: kind.warrantyMonths } : {}),
    });
  }
  for (const product of catalog) if (!used.has(product)) rows.push(product);

  return dedupeCatalogProducts(rows)
    .slice(0, MAX_RESULTS)
    .map((product) => {
      if (product.imageUrl) return product;
      const imageUrl = photoFor(catalogIdentity(product.title, product.brand), photos);
      return imageUrl ? { ...product, imageUrl } : product;
    });
}

// ---------------------------------------------------------------------------------------------------------------
// Endpoints
// ---------------------------------------------------------------------------------------------------------------

/** Google's shopping-flavoured suggestions. `client=firefox` makes the answer plain JSON. */
export function googleSuggestUrl(query: string): string {
  return `https://suggestqueries.google.com/complete/search?client=firefox&ds=sh&hl=en&q=${encodeURIComponent(query)}`;
}

/**
 * Google's everyday suggestions, not its shopping ones. These correct a misspelt word ("goodwee inverter" answers
 * "goodwe inverter"); the shopping feed answers nothing at all.
 */
export function googleWebSuggestUrl(query: string): string {
  return `https://suggestqueries.google.com/complete/search?client=firefox&hl=en&q=${encodeURIComponent(query)}`;
}

/** Amazon's search box suggestions. */
export function amazonSuggestUrl(query: string): string {
  return `https://completion.amazon.com/api/2017/suggestions?mid=ATVPDKIKX0DER&alias=aps&limit=11&prefix=${encodeURIComponent(query)}`;
}

/** `search_simple` and `action=process` make the CGI run; `json=1` is the response shape. */
export function openProductsSearchUrl(query: string): string {
  const params = [
    `search_terms=${encodeURIComponent(query)}`,
    'search_simple=1',
    'action=process',
    'json=1',
    'page_size=12',
    'fields=code,product_name,product_name_en,brands,categories,image_front_url,image_url',
  ];
  return `https://world.openproductsfacts.org/cgi/search.pl?${params.join('&')}`;
}

/**
 * Article thumbnails for the same words, used only to find a photo of the product itself (see `photoFor`).
 * `origin=*` lets a web page read the answer; the phone ignores it.
 */
export function wikipediaPhotosUrl(query: string): string {
  const params = [
    'action=query',
    'format=json',
    'generator=search',
    `gsrsearch=${encodeURIComponent(query)}`,
    'gsrnamespace=0',
    'gsrlimit=20',
    'prop=pageimages',
    'piprop=thumbnail',
    'pithumbsize=480',
    'pilimit=20',
    'origin=*',
  ];
  return `https://en.wikipedia.org/w/api.php?${params.join('&')}`;
}

function reasonOf(error: unknown): CatalogSearchError['reason'] {
  return error instanceof CatalogSearchError ? error.reason : 'unavailable';
}

/** A web page may not set its own User-Agent without triggering a CORS preflight; the phone can. */
function isBrowserPage(): boolean {
  const scope = globalThis as { document?: unknown; navigator?: { product?: string } };
  return scope.document !== undefined && scope.navigator?.product !== 'ReactNative';
}

async function getJson(url: string, fetchImpl: FetchLike, timeoutMs: number, headers: Record<string, string> = {}): Promise<unknown> {
  return fetchWith(url, fetchImpl, timeoutMs, { Accept: 'application/json', ...headers }, (response) => response.json());
}

async function getText(url: string, fetchImpl: FetchLike, timeoutMs: number, headers: Record<string, string> = {}): Promise<string> {
  return fetchWith(url, fetchImpl, timeoutMs, headers, async (response) => {
    if (!response.text) throw new Error('No text reader.');
    return response.text();
  });
}

/** One GET with a deadline. A non-2xx answer, a timeout, or a body that cannot be read is a `CatalogSearchError`. */
async function fetchWith<T>(
  url: string,
  fetchImpl: FetchLike,
  timeoutMs: number,
  headers: Record<string, string>,
  read: (response: FetchResponse) => Promise<T>
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    let response;
    try {
      response = await fetchImpl(url, {
        signal: controller.signal,
        headers: { ...(isBrowserPage() ? {} : { 'User-Agent': USER_AGENT }), ...headers },
      });
    } catch (error) {
      if (controller.signal.aborted || (error as { name?: string } | null)?.name === 'AbortError') {
        throw new CatalogSearchError('timeout', 'The catalog search timed out.');
      }
      throw new CatalogSearchError('offline', 'The catalog search could not be reached.');
    }
    if (!response.ok) throw new CatalogSearchError('unavailable', `The catalog answered ${response.status}.`);
    try {
      return await read(response);
    } catch {
      throw new CatalogSearchError('unavailable', 'The catalog answered with something unreadable.');
    }
  } finally {
    clearTimeout(timer);
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Spelling
// ---------------------------------------------------------------------------------------------------------------

/** The fewest single-letter changes (insert, delete, replace) that turn `a` into `b`. */
function editDistance(a: string, b: string): number {
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    const current = [i];
    for (let j = 1; j <= b.length; j += 1) {
      const swap = (previous[j - 1] ?? 0) + (a[i - 1] === b[j - 1] ? 0 : 1);
      current.push(Math.min(swap, (previous[j] ?? 0) + 1, (current[j - 1] ?? 0) + 1));
    }
    previous = current;
  }
  return previous[b.length] ?? 0;
}

/** How many wrong letters a typed word may have and still be read as a misspelling. Short words and model codes are exact. */
function allowedTypos(word: string): number {
  if (word.length < 4 || /\d/.test(word)) return 0;
  return word.length < 7 ? 1 : 2;
}

/**
 * The typed words with their spelling fixed by `suggestion`, or null when the suggestion is not those same words
 * spelt properly: the same number of words, each within a letter or two of what was typed, at least one different.
 * The word still being typed is compared by its start, so "goodwee inv" is fixed by "goodwe inverter" and stays "goodwe inv".
 */
export function correctSpelling(typed: string, suggestion: string): string | null {
  const wanted = wordsOf(typed);
  const offered = wordsOf(suggestion);
  if (wanted.length === 0 || wanted.length !== offered.length) return null;

  const fixed: string[] = [];
  let changed = false;
  for (let index = 0; index < wanted.length; index += 1) {
    const word = wanted[index] ?? '';
    const other = offered[index] ?? '';
    const isLast = index === wanted.length - 1;
    if (word === other || (isLast && other.startsWith(word))) {
      fixed.push(word);
      continue;
    }
    const compared = isLast ? other.slice(0, word.length) : other;
    if (editDistance(compared, word) > allowedTypos(word)) return null;
    fixed.push(other);
    changed = true;
  }
  return changed ? fixed.join(' ') : null;
}

/** The typed words spelt the way Google's everyday suggestions spell them, or null when there is nothing to fix. */
async function spellingFix(typed: string, fetchImpl: FetchLike, timeoutMs: number): Promise<string | null> {
  try {
    const suggestions = parseSuggestions(await getJson(googleWebSuggestUrl(typed), fetchImpl, timeoutMs));
    for (const suggestion of suggestions) {
      const fixed = correctSpelling(typed, suggestion);
      if (fixed) return fixed;
    }
  } catch {
    // No correction is available. The search simply has no matches.
  }
  return null;
}

/**
 * Asks both suggestion feeds, Open Products Facts and the photo source at once and returns clean product names. A source that is
 * busy, slow or empty is skipped. When nothing matches, the words are checked for a misspelling and searched once more
 * as corrected. The call fails only when every source is unreachable, which is the one case where the Add screen says
 * the phone is offline.
 */
export async function searchProductCatalog(
  query: string,
  fetchImpl: FetchLike = fetch as unknown as FetchLike,
  timeoutMs: number = CATALOG_TIMEOUT_MS
): Promise<CatalogProduct[]> {
  const typed = query.replace(/\s+/g, ' ').trim();
  if (typed.length < 2) return [];

  const results = await searchWords(typed, fetchImpl, timeoutMs);
  if (results.length > 0) return results;

  const fixed = await spellingFix(typed, fetchImpl, timeoutMs);
  if (!fixed) return [];
  return searchWords(fixed, fetchImpl, timeoutMs).catch(() => []);
}

/** One pass over every source for these exact words. */
async function searchWords(typed: string, fetchImpl: FetchLike, timeoutMs: number): Promise<CatalogProduct[]> {
  const [google, amazon, catalog, pages] = await Promise.allSettled([
    getJson(googleSuggestUrl(typed), fetchImpl, timeoutMs).then(parseSuggestions),
    getJson(amazonSuggestUrl(typed), fetchImpl, timeoutMs).then(parseSuggestions),
    getJson(openProductsSearchUrl(typed), fetchImpl, timeoutMs).then((body) => parseOpenProducts(body, typed)),
    getJson(wikipediaPhotosUrl(typed), fetchImpl, timeoutMs).then(parsePagePhotos),
  ]);
  const settled = [google, amazon, catalog, pages];

  const results = buildCatalogResults({
    query: typed,
    suggestionLists: [google, amazon].flatMap((result) => (result.status === 'fulfilled' ? [result.value] : [])),
    catalog: catalog.status === 'fulfilled' ? catalog.value : [],
    photos: pages.status === 'fulfilled' ? pages.value : [],
  });
  if (results.length > 0) return results;

  const reasons = settled.flatMap((result) => (result.status === 'rejected' ? [reasonOf(result.reason)] : []));
  if (reasons.length === settled.length && reasons.every((reason) => reason === 'offline')) {
    throw new CatalogSearchError('offline', 'The product catalogs could not be reached.');
  }
  return [];
}

// ---------------------------------------------------------------------------------------------------------------
// A verified photo of one product
// ---------------------------------------------------------------------------------------------------------------

export interface PhotoCandidate {
  url: string;
  /** The same picture from a host that is more likely to answer, tried when `url` does not. */
  fallbackUrl?: string;
  /** What the source calls the picture. It must carry the product's words. */
  title: string;
  source: 'wikipedia' | 'commons' | 'duckduckgo';
  /** The size the source reports, used only when the picture's own header cannot be read. */
  width?: number;
  height?: number;
}

/** The shortest and longest edge a product photo may have, and the widest it may be next to its height. */
const MIN_SHORT_EDGE = 240;
const MIN_LONG_EDGE = 320;
const MAX_ASPECT = 2.2;
const MIN_PHOTO_BYTES = 4_000;
const MAX_PHOTO_BYTES = 3_000_000;
/** The first bytes of a picture hold its size; there is no need to read the rest to check it. */
const PHOTO_PREFIX_BYTES = 65_536;
const PHOTO_FORMATS = /^image\/(?:jpeg|jpg|png|webp)\b/i;
/** The most candidates fetched and checked for one product. */
const MAX_PHOTO_CANDIDATES = 6;
const PHOTO_CHECK_TIMEOUT_MS = 4_000;

/** Words in a picture's title or address that say it is a logo, an icon, a banner or a person, not the product. */
const NOT_A_PRODUCT_PHOTO = /(?:^|[^a-z])(?:logo|logos|icon|icons|favicon|wordmark|sprite|avatar|banner|flag|map|portrait|headshot|placeholder)(?:[^a-z]|$)/i;
/** Things sold for a product. A picture titled with one of these is of that, unless the product's name says so too. */
const OTHER_THING_WORDS = new Set([...ACCESSORY_ANYWHERE, 'charger', 'cable', 'adapter', 'adaptor', 'dongle', 'dongles']);
const FILLER_WORDS = new Set(['with', 'and', 'the', 'for', 'of', 'in', 'a', 'an', 'by', 'to']);

/** An https address on a public host: not a bare IP address, not "localhost", not an internal name. */
function isPublicHttps(url: string): boolean {
  const host = /^https:\/\/([^/?#:@]+)(?:[:/?#]|$)/i.exec(url)?.[1]?.toLowerCase();
  if (!host || !host.includes('.')) return false;
  return !/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host) && !/\.(?:local|internal|localhost)$/.test(host);
}

/** A picture titled like this belongs to a list, a review, a manual or a sale post, not to the product page. */
const ABOUT_SOMETHING_ELSE =
  /\b(?:best|vs|versus|reviews?|compared?|comparison|manuals?|guide|tutorial|how to|for sale|sale|wholesale|cheap|discount|clearance|coupon|price|prices|pricing|deals?|problems?|issues?|errors?|fix|repair|rumou?rs?|leaks?|news|top \d+)\b/;

/**
 * True when a picture's title is about this product: its words sit together in the title (within two words of
 * each other's span, in any order), a plural or longer form of a word counts, "10 kW" counts for "10kw", every
 * model number matches exactly, and one plain word may be missing from a name of four or more. A title for
 * something sold alongside the product ("case", "charger", "dongle") or for a list, review or sale post is refused
 * unless the name says so. "Denon - Point de lendemain" is not "Denon PerL Pro", and "7 Best Earbuds for iPhones"
 * is not "iPhone Earbuds Wireless".
 */
export function titleMatches(name: string, title: string): boolean {
  const named = wordsOf(name);
  const wanted = named.filter((word) => !CAPACITY_WORD.test(word) && !FILLER_WORDS.has(word));
  if (wanted.length === 0) return false;

  const have = wordsOf(title);
  if (have.some((word) => OTHER_THING_WORDS.has(word) && !named.includes(word))) return false;
  const elsewhere = fold(title).match(new RegExp(ABOUT_SOMETHING_ELSE.source, 'g')) ?? [];
  if (elsewhere.some((phrase) => !named.includes(phrase))) return false;

  // Where in the title each word of the name sits. A model number split in two ("10 kW") sits at both parts.
  const places = wanted.map((word) => {
    const hasDigit = /\d/.test(word);
    const spots: number[] = [];
    have.forEach((other, index) => {
      if (other === word || (!hasDigit && word.length >= 4 && (other.startsWith(word) || (other.length >= 4 && word.startsWith(other))))) {
        spots.push(index);
      } else if (hasDigit && index + 1 < have.length && `${other}${have[index + 1]}` === word) {
        spots.push(index, index + 1);
      }
    });
    return { hasDigit, spots };
  });

  const allowedMisses = wanted.length >= 4 ? 1 : 0;
  const span = wanted.length + 2;
  for (let start = 0; start < have.length; start += 1) {
    let missing = 0;
    let modelsPresent = true;
    for (const place of places) {
      if (place.spots.some((spot) => spot >= start && spot < start + span)) continue;
      if (place.hasDigit) {
        modelsPresent = false;
        break;
      }
      missing += 1;
    }
    if (modelsPresent && missing <= allowedMisses) return true;
  }
  return false;
}

/**
 * `titleMatches`, and for a name with no model number ("Apple Earbuds Wireless" names a kind of product more than
 * one product) the title must also hold the name as a phrase or open with its first word, as a product page does.
 */
export function titleIsAbout(name: string, title: string): boolean {
  if (!titleMatches(name, title)) return false;
  return /\d/.test(name) || titleRank(name, title) <= 1;
}

/** The size of a JPEG, PNG or WebP from its first bytes, or null when they are not one of those. */
export function imageSize(bytes: Uint8Array): { width: number; height: number } | null {
  const at = (index: number) => bytes[index] ?? 0;
  const u16 = (index: number) => (at(index) << 8) | at(index + 1);
  const u16le = (index: number) => at(index) | (at(index + 1) << 8);
  const u24le = (index: number) => at(index) | (at(index + 1) << 8) | (at(index + 2) << 16);
  const ascii = (from: number, to: number) => String.fromCharCode(...Array.from(bytes.slice(from, to)));

  if (bytes.length >= 24 && at(0) === 0x89 && ascii(1, 4) === 'PNG') {
    return { width: ((at(16) << 24) | (at(17) << 16) | (at(18) << 8) | at(19)) >>> 0, height: ((at(20) << 24) | (at(21) << 16) | (at(22) << 8) | at(23)) >>> 0 };
  }
  if (at(0) === 0xff && at(1) === 0xd8) {
    let index = 2;
    while (index + 9 < bytes.length) {
      if (at(index) !== 0xff) {
        index += 1;
        continue;
      }
      const marker = at(index + 1);
      if (marker === 0xff) {
        index += 1;
        continue;
      }
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
        index += 2;
        continue;
      }
      const isFrame = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
      if (isFrame) return { height: u16(index + 5), width: u16(index + 7) };
      const length = u16(index + 2);
      if (length < 2) return null;
      index += 2 + length;
    }
    return null;
  }
  if (bytes.length >= 30 && ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') {
    const kind = ascii(12, 16);
    if (kind === 'VP8 ') return { width: u16le(26) & 0x3fff, height: u16le(28) & 0x3fff };
    if (kind === 'VP8L') {
      const bits = (at(21) | (at(22) << 8) | (at(23) << 16) | (at(24) << 24)) >>> 0;
      return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
    }
    if (kind === 'VP8X') return { width: u24le(24) + 1, height: u24le(27) + 1 };
  }
  return null;
}

function sensibleShape(width: number, height: number): boolean {
  if (!(width > 0 && height > 0)) return false;
  const aspect = width / height;
  return Math.min(width, height) >= MIN_SHORT_EDGE && Math.max(width, height) >= MIN_LONG_EDGE && aspect <= MAX_ASPECT && aspect >= 1 / MAX_ASPECT;
}

/**
 * Fetches the start of a picture and says whether it can be used as a product photo: the host answered 200 (or 206
 * for the part asked for), it is a JPEG, PNG or WebP (never an SVG, icon or GIF), the file is neither a speck nor
 * huge, and its size and shape are those of a photograph, not an icon or a banner. Any failure is `false`.
 */
export async function verifyPhotoUrl(
  url: string,
  hint: { width?: number; height?: number } = {},
  fetchImpl: FetchLike = fetch as unknown as FetchLike,
  timeoutMs: number = PHOTO_CHECK_TIMEOUT_MS
): Promise<boolean> {
  if (!isPublicHttps(url)) return false;
  try {
    return await fetchWith(url, fetchImpl, timeoutMs, { Accept: 'image/*', Range: `bytes=0-${PHOTO_PREFIX_BYTES - 1}` }, async (response) => {
      if (response.status !== 200 && response.status !== 206) return false;
      if (!PHOTO_FORMATS.test(response.headers?.get('content-type') ?? '')) return false;

      const rangeTotal = /\/(\d+)\s*$/.exec(response.headers?.get('content-range') ?? '')?.[1];
      const total = response.status === 206 ? Number(rangeTotal ?? Number.NaN) : Number(response.headers?.get('content-length') ?? Number.NaN);
      if (Number.isFinite(total) && (total > MAX_PHOTO_BYTES || total < MIN_PHOTO_BYTES)) return false;
      if (!response.arrayBuffer) return false;

      const bytes = new Uint8Array(await response.arrayBuffer());
      if (response.status === 200 && (bytes.length > MAX_PHOTO_BYTES || bytes.length < MIN_PHOTO_BYTES)) return false;
      const size = imageSize(bytes) ?? (hint.width && hint.height ? { width: hint.width, height: hint.height } : null);
      return size !== null && sensibleShape(size.width, size.height);
    });
  } catch {
    return false;
  }
}

/** Wikimedia Commons files whose names match the words. `iiprop` must be percent-encoded or the API answers with a web page. */
export function commonsImagesUrl(query: string): string {
  const params = [
    'action=query',
    'format=json',
    'generator=search',
    'gsrnamespace=6',
    'gsrlimit=10',
    `gsrsearch=${encodeURIComponent(query)}`,
    'prop=imageinfo',
    `iiprop=${encodeURIComponent('url|size|mime')}`,
    'iiurlwidth=800',
    'origin=*',
  ];
  return `https://commons.wikimedia.org/w/api.php?${params.join('&')}`;
}

/** Commons photos whose file name is about this product, best search match first. */
export function parseCommonsImages(body: unknown, name: string): PhotoCandidate[] {
  const pages = (body as { query?: { pages?: unknown } } | null)?.query?.pages;
  if (!pages || typeof pages !== 'object') return [];
  const found: (PhotoCandidate & { index: number })[] = [];
  for (const raw of Object.values(pages as Record<string, unknown>)) {
    if (!raw || typeof raw !== 'object') continue;
    const page = raw as { title?: unknown; index?: unknown; imageinfo?: unknown };
    const info = Array.isArray(page.imageinfo) ? (page.imageinfo[0] as Record<string, unknown> | undefined) : undefined;
    if (!info || !PHOTO_FORMATS.test(text(info.mime))) continue;
    const title = text(page.title).replace(/^File:/i, '').replace(/\.[a-z0-9]{3,4}$/i, '').replace(/_/g, ' ');
    const url = text(info.thumburl) || text(info.url);
    if (!isPublicHttps(url) || NOT_A_PRODUCT_PHOTO.test(`${title} ${url}`) || !titleIsAbout(name, title)) continue;
    const thumbnailed = text(info.thumburl) !== '';
    const width = Number(thumbnailed ? info.thumbwidth : info.width);
    const height = Number(thumbnailed ? info.thumbheight : info.height);
    found.push({
      url,
      title,
      source: 'commons',
      ...(width > 0 && height > 0 ? { width, height } : {}),
      index: typeof page.index === 'number' ? page.index : 99,
    });
  }
  return found.sort((a, b) => a.index - b.index).map(({ index: _index, ...candidate }) => candidate);
}

/** DuckDuckGo hands out a token with its image-search page; the JSON search needs it. */
export function duckDuckGoPageUrl(query: string): string {
  return `https://duckduckgo.com/?q=${encodeURIComponent(query)}&iax=images&ia=images`;
}

export function parseDuckDuckGoToken(html: string): string | null {
  return /vqd=["']?(\d+-[\d-]+)/.exec(html)?.[1] ?? null;
}

export function duckDuckGoImagesUrl(query: string, token: string): string {
  return `https://duckduckgo.com/i.js?l=us-en&o=json&q=${encodeURIComponent(query)}&vqd=${encodeURIComponent(token)}&f=,,,,,&p=1`;
}

/** DuckDuckGo image results whose title is about this product. `fallbackUrl` is DuckDuckGo's own copy of the picture. */
export function parseDuckDuckGoImages(body: unknown, name: string): PhotoCandidate[] {
  const results = (body as { results?: unknown } | null)?.results;
  if (!Array.isArray(results)) return [];
  const seen = new Set<string>();
  const found: PhotoCandidate[] = [];
  for (const raw of results as Record<string, unknown>[]) {
    if (!raw || typeof raw !== 'object') continue;
    const url = text(raw.image);
    const title = text(raw.title);
    if (!isPublicHttps(url) || seen.has(url) || NOT_A_PRODUCT_PHOTO.test(`${title} ${url}`) || !titleIsAbout(name, title)) continue;
    seen.add(url);
    const thumbnail = text(raw.thumbnail);
    const width = Number(raw.width);
    const height = Number(raw.height);
    found.push({
      url,
      title,
      source: 'duckduckgo',
      ...(isPublicHttps(thumbnail) ? { fallbackUrl: thumbnail } : {}),
      ...(width > 0 && height > 0 ? { width, height } : {}),
    });
  }
  return found;
}

/** The words to look a photo up by: the name, with the brand and the model number added when the name lacks them. */
export function productPhotoQuery(name: string, brand = '', model = ''): string {
  const folded = fold(name);
  const parts = [name.trim()];
  const maker = brand.trim();
  if (maker !== '' && !folded.includes(fold(maker))) parts.unshift(maker);
  const code = model.trim();
  if (code !== '' && fold(code) !== 'not specified' && !folded.includes(fold(code))) parts.push(code);
  return parts.join(' ').replace(/\s+/g, ' ').trim();
}

/** DuckDuckGo wants a browser-like request for its image search. */
const IMAGE_SEARCH_HEADERS = { Referer: 'https://duckduckgo.com/' };

async function wikipediaCandidates(name: string, fetchImpl: FetchLike, timeoutMs: number): Promise<PhotoCandidate[]> {
  const url = photoFor(name, parsePagePhotos(await getJson(wikipediaPhotosUrl(name), fetchImpl, timeoutMs)));
  return url ? [{ url, title: name, source: 'wikipedia' }] : [];
}

async function commonsCandidates(name: string, fetchImpl: FetchLike, timeoutMs: number): Promise<PhotoCandidate[]> {
  return parseCommonsImages(await getJson(commonsImagesUrl(name), fetchImpl, timeoutMs), name);
}

async function duckDuckGoCandidates(query: string, name: string, fetchImpl: FetchLike, timeoutMs: number): Promise<PhotoCandidate[]> {
  const token = parseDuckDuckGoToken(await getText(duckDuckGoPageUrl(query), fetchImpl, timeoutMs, IMAGE_SEARCH_HEADERS));
  if (!token) return [];
  return parseDuckDuckGoImages(await getJson(duckDuckGoImagesUrl(query, token), fetchImpl, timeoutMs, IMAGE_SEARCH_HEADERS), name);
}

/** Photographs from free-licensed pages come first, then retail pictures; a vector drawing is the last resort. */
function candidateRank(candidate: PhotoCandidate): number {
  if (/\.svg(?:\.png)?(?:[?#]|$)/i.test(candidate.url)) return 3;
  return candidate.source === 'wikipedia' ? 0 : candidate.source === 'commons' ? 1 : 2;
}

/**
 * Among pictures from one kind of source, the clearest evidence first: a title that holds the product's name as a
 * phrase, then one that opens with its first word (a product page names the product before anything else).
 */
function titleRank(name: string, title: string): number {
  const folded = ` ${wordsOf(title).join(' ')} `;
  if (folded.includes(` ${wordsOf(name).join(' ')} `)) return 0;
  return wordsOf(title)[0] === wordsOf(name)[0] ? 1 : 2;
}

/**
 * A photo of exactly this product, or undefined. Wikipedia, Wikimedia Commons and DuckDuckGo image results are asked at
 * once for the brand and model name. A result is kept only when its title carries the product's words, then the first
 * few are fetched and checked (`verifyPhotoUrl`), and the best one that passes is returned. Every failure along the
 * way means "no photo", never an error: the caller shows a labelled stand-in instead.
 */
export async function findProductPhoto(
  title: string,
  fetchImpl: FetchLike = fetch as unknown as FetchLike,
  timeoutMs: number = CATALOG_TIMEOUT_MS
): Promise<string | undefined> {
  const query = title.replace(/\s+/g, ' ').trim();
  const name = wordsOf(query).filter((word) => !CAPACITY_WORD.test(word)).join(' ');
  if (name.length < 3) return undefined;

  const gathered = await Promise.allSettled([
    wikipediaCandidates(name, fetchImpl, timeoutMs),
    commonsCandidates(name, fetchImpl, timeoutMs),
    duckDuckGoCandidates(query, name, fetchImpl, timeoutMs),
  ]);
  const candidates = gathered
    .flatMap((result) => (result.status === 'fulfilled' ? result.value : []))
    .map((candidate, order) => ({ candidate, order }))
    .sort(
      (a, b) =>
        candidateRank(a.candidate) - candidateRank(b.candidate) ||
        titleRank(name, a.candidate.title) - titleRank(name, b.candidate.title) ||
        a.order - b.order
    )
    .map(({ candidate }) => candidate)
    .slice(0, MAX_PHOTO_CANDIDATES);

  const checked = await Promise.all(
    candidates.map(async (candidate) => {
      for (const url of [candidate.url, candidate.fallbackUrl]) {
        if (url && (await verifyPhotoUrl(url, candidate, fetchImpl, Math.min(timeoutMs, PHOTO_CHECK_TIMEOUT_MS)))) return url;
      }
      return undefined;
    })
  );
  return checked.find((url) => url !== undefined);
}

/**
 * The phone's search: ask the `lookup-product` Edge Function first, and when it is unreachable, slow, or has
 * nothing, ask the same live endpoints directly. The Edge Function runs `searchProductCatalog` itself, so it
 * never calls this wrapper.
 */
export function createClientCatalogSearch({
  lookup,
  direct = searchProductCatalog,
  edgeTimeoutMs = 4_000,
}: {
  lookup?: (query: string, signal: AbortSignal) => Promise<CatalogProduct[] | null>;
  direct?: (query: string) => Promise<CatalogProduct[]>;
  edgeTimeoutMs?: number;
}) {
  return async (query: string): Promise<CatalogProduct[]> => {
    const needle = query.replace(/\s+/g, ' ').trim();
    if (needle.length < 2) return [];
    if (lookup) {
      const controller = new AbortController();
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        const deadline = new Promise<null>((resolve) => {
          timer = setTimeout(() => {
            resolve(null);
            controller.abort();
          }, edgeTimeoutMs);
        });
        const products = await Promise.race([lookup(needle, controller.signal), deadline]);
        if (products && products.length > 0) return dedupeCatalogProducts(products).slice(0, MAX_RESULTS);
      } catch {
        // Not deployed, signed out, or no network to Supabase: the public endpoints are independent of it.
      } finally {
        clearTimeout(timer);
      }
    }
    return direct(needle);
  };
}

/**
 * The phone's photo lookup: ask the `lookup-product` Edge Function for a verified photo first, and look for one
 * directly when it is unreachable, slow, or found none. A phone's own connection is often let through where a data
 * centre's is not, so an empty answer from the function is not final.
 */
export function createClientPhotoSearch({
  lookup,
  direct = findProductPhoto,
  edgeTimeoutMs = 7_000,
}: {
  lookup?: (title: string, signal: AbortSignal) => Promise<string | null>;
  direct?: (title: string) => Promise<string | undefined>;
  edgeTimeoutMs?: number;
}) {
  return async (title: string): Promise<string | undefined> => {
    const needle = title.replace(/\s+/g, ' ').trim();
    if (needle.length < 3) return undefined;
    if (lookup) {
      const controller = new AbortController();
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        const deadline = new Promise<null>((resolve) => {
          timer = setTimeout(() => {
            resolve(null);
            controller.abort();
          }, edgeTimeoutMs);
        });
        const photo = await Promise.race([lookup(needle, controller.signal), deadline]);
        if (photo && isPublicHttps(photo)) return photo;
      } catch {
        // Not deployed, signed out, or no network to Supabase: the public endpoints are independent of it.
      } finally {
        clearTimeout(timer);
      }
    }
    return direct(needle);
  };
}
