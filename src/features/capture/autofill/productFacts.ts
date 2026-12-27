import { cleanPageDetails, stripTrackingParams } from '@/features/catalog/online/pageImage';
import { tidy } from '@/features/catalog/online/textClean';

import { guardBrand } from './fieldGuards';
import { FACT_KEYS, agreed, factFromSpec, flat, type FactKey, type ItemFacts } from './itemFacts';
import { listingHints, capacityFromText, powerFromText } from './listingHints';

const SEARCH_HOST = /^(?:www\.|m\.|images\.)?(?:google|bing|duckduckgo|yahoo|ecosia|startpage)\.[a-z.]+$|^search\./i;

/** A page of search results describes many products, so nothing on it is taken as this item's. */
export function isSearchPage(url: string): boolean {
  try {
    return SEARCH_HOST.test(new URL(url).hostname);
  } catch {
    return true;
  }
}

const LISTING_SEGMENTS = new Set([
  'shop',
  'store',
  'collections',
  'collection',
  'category',
  'categories',
  'items',
  'catalog',
  'catalogue',
  'browse',
  'search',
  'deals',
]);

/** True for an index or category/collection path, but not a product detail path such as `/products/widget-3`. */
export function isListingPage(url: string): boolean {
  try {
    const parsed = new URL(url);
    const segments = parsed.pathname
      .split('/')
      .filter(Boolean)
      .map((segment) => {
        try {
          return decodeURIComponent(segment).toLowerCase();
        } catch {
          return segment.toLowerCase();
        }
      });
    const productAt = segments.findIndex((segment) => segment === 'product' || segment === 'products');
    if (productAt !== -1) return productAt === segments.length - 1;
    if (segments.some((segment) => LISTING_SEGMENTS.has(segment))) return true;
    return parsed.searchParams.has('page') || parsed.searchParams.has('p');
  } catch {
    return false;
  }
}

type Row = Record<string, unknown>;

const isRow = (value: unknown): value is Row => typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown): string => (typeof value === 'string' ? tidy(value) : '');
const rowsOf = (value: unknown): Row[] => (Array.isArray(value) ? value.filter(isRow) : []);

/**
 * The page's own product. A page can also describe related products; then the one named in the title is used, and
 * when that is not exactly one, none is.
 */
function mainProduct(products: readonly Row[], titles: string): Row[] {
  const names = new Set(products.map((product) => flat(text(product.name))));
  if (names.size <= 1) return [...products];
  const inTitle = [...names].filter((name) => name !== '' && flat(titles).includes(name));
  return inTitle.length === 1 ? products.filter((product) => flat(text(product.name)) === inTitle[0]) : [];
}

/** A model number has a digit, is not a barcode, and is not just the shop's stock number under another name. */
function modelOf(value: string, sku: string | readonly string[], titles: string): string | undefined {
  if (value.length < 2 || value.length > 40 || !/\d/.test(value)) return undefined;
  // A pure digit string of 8 or more (retailer product id, barcode, stock number) is not a manufacturer model code.
  if (/^\d{8,}$/.test(value.replace(/[\s./-]/g, ''))) return undefined;
  const skus = (typeof sku === 'string' ? [sku] : sku).map(flat).filter(Boolean);
  return skus.includes(flat(value)) && !flat(titles).includes(flat(value)) ? undefined : value;
}

const MODEL_LABEL = /^(?:product\s+)?model(?:\s*(?:number|no\.?|code|#|series))?$|^(?:mpn|manufacturer(?:'s)? part (?:number|no\.?))$/i;
const IDENTIFIER_LABEL = /^(?:sku|stock(?:\s*(?:code|number|no\.?))?|barcode|upc|ean|gtin|product\s+id)$/i;
const HEADING_NOISE =
  /^(?:product\s+)?(?:details?|description|specifications?|specs?|features?|overview|highlights?|reviews?|questions?(?:\s*&\s*answers)?|related|similar|you may also like|what'?s in the box|in the box|key features?|technical (?:details?|specifications?)|additional information|at a glance)$|^(?:\d+(?:\.\d+)?\s*)?(?:customer\s+)?(?:reviews?|ratings?|stars?)$/i;
const IDENTIFIER_HEADING = /^(?:sku|upc|ean|gtin|barcode|stock(?:\s*(?:code|number|no\.?))?|product\s+id)\b/i;
const MODEL_HEADING = /^(?:product\s+)?model(?:\s*(?:number|no\.?|code|#))?\s*[:\-–—]\s*(.+)$/i;
const MODEL_HEADING_SPACED = /^(?:product\s+)?model(?:\s*(?:number|no\.?|code|#))?\s+(.+)$/i;

/** The model or variant name a product heading carries, or undefined when the heading is section or shop text. */
function headingModel(raw: string): string | undefined {
  const value = tidy(raw);
  if (value === '' || HEADING_NOISE.test(value) || IDENTIFIER_HEADING.test(value)) return undefined;
  const labelled = MODEL_HEADING.exec(value) ?? MODEL_HEADING_SPACED.exec(value);
  if (labelled?.[1]) return labelled[1].trim();
  const pair = /^([^:]{2,40}):\s*(.+)$/.exec(value);
  if (pair) return MODEL_LABEL.test((pair[1] ?? '').trim()) ? (pair[2] ?? '').trim() : undefined;
  const dashed = /^([^:]{2,40}?)\s+[-–—]\s+(.+)$/.exec(value);
  if (dashed) return MODEL_LABEL.test((dashed[1] ?? '').trim()) ? (dashed[2] ?? '').trim() : undefined;
  return value;
}

const HOLDS_LITRES_OR_KILOS =
  /\b(?:fridge|refrigerator|freezer|oven|microwave|air fryer|cooker|kettle|washer|washing machine|dryer|hot water|dehumidifier)\b/i;

/** Ratings named in the title, as in "LG 635L Fridge" or "Inverter 1200W" / "Battery 13.5kWh". */
function titleFacts(title: string): ItemFacts {
  if (/\bfor\b/i.test(title)) return {};
  const only = (pattern: RegExp) => {
    const found = [...title.matchAll(pattern)];
    return found.length === 1 ? (found[0]?.[0] ?? '') : '';
  };
  const facts: ItemFacts = {};
  const capacity = capacityFromText(title);
  if (capacity) facts.capacity = capacity;
  if (!facts.capacity && HOLDS_LITRES_OR_KILOS.test(title)) {
    Object.assign(facts, factFromSpec('Capacity', only(/(?<![\w./-])\d+(?:\.\d+)?\s?(?:kg)\b/gi)));
  }
  const power = powerFromText(title);
  if (power) facts.power = power;
  Object.assign(facts, factFromSpec('Voltage', only(/(?<![\w./-])\d+(?:-\d+)?\s?v\b/gi)));
  return facts;
}

/**
 * Reads what a product page's script reported: its title, OpenGraph tags and schema.org Product. Null when the message
 * carries no product page. A page never gives a serial number, because it describes the product and not the one bought.
 */
export function productFacts(message: string): ItemFacts | null {
  let page: unknown;
  try {
    page = (JSON.parse(message) as { product?: unknown } | null)?.product;
  } catch {
    return null;
  }
  if (!isRow(page)) return null;
  const url = typeof page.url === 'string' ? page.url : '';
  if (!/^https?:/i.test(url) || isSearchPage(url)) return null;

  const shownTitle = text(page.ogTitle) || text(page.title);
  const titles = `${text(page.ogTitle)} ${text(page.title)}`;
  const rawProducts = rowsOf(page.products);
  const products = mainProduct(rawProducts, titles);
  // A listing page can hold many cards; its visible capacity row may belong to a different product.
  const listing = isListingPage(url) || (rawProducts.length > 1 && products.length === 0);
  // Its cleaning finds a code in brackets, and the maker's own site when the product is named after it.
  const named = cleanPageDetails({ name: typeof page.ogTitle === 'string' && page.ogTitle ? page.ogTitle : text(page.title), url });

  const facts: ItemFacts = { source: stripTrackingParams(url) };
  const inferred = new Set<FactKey>();
  const put = (key: FactKey, value: string | undefined) => {
    if (value) facts[key] = value;
  };
  /** Uses the first source that says anything; a conflict inside that source leaves the field blank. */
  const choose = (key: FactKey, layers: readonly { values: readonly (string | undefined)[]; inferred?: boolean }[]) => {
    for (const layer of layers) {
      const present = layer.values.filter((value): value is string => value !== undefined && value !== '');
      if (present.length === 0) continue;
      const value = agreed(present);
      if (value) {
        facts[key] = value;
        if (layer.inferred) inferred.add(key);
      }
      return;
    }
  };

  const brands = products.map((product) => {
    const name = text(product.name);
    const manufacturer = text(product.manufacturer);
    return guardBrand(text(product.brand), { url, name, manufacturer }) ?? guardBrand(manufacturer, { url, name });
  });
  const titled = guardBrand(text(page.ogBrand), { url, name: named.name }) ?? guardBrand(named.brand, { url, name: named.name });
  const structuredBrand = brands.some(Boolean) ? agreed(brands) : titled;
  if (structuredBrand) facts.brand = structuredBrand;

  const models = products.map((product) => {
    const sku = text(product.sku);
    return modelOf(text(product.model), sku, titles) ?? modelOf(text(product.mpn), sku, titles);
  });
  // Spec lines read from the page itself, such as "SKU: 448798-01".
  const visible = rowsOf(page.visible);
  const headings = (Array.isArray(page.headings) ? page.headings : []).map((heading) => text(heading)).filter(Boolean);
  const skus = [
    ...products.map((product) => text(product.sku)),
    ...visible.filter((row) => IDENTIFIER_LABEL.test(text(row.name))).map((row) => text(row.value)),
  ].filter(Boolean);
  const modelFromRows = (() => {
    const rows = visible.filter((row) => MODEL_LABEL.test(text(row.name)));
    if (rows.length === 0) return undefined;
    const exact = rows.filter((row) => !/series/i.test(text(row.name)));
    const chosen = exact.length > 0 ? exact : rows;
    return agreed(chosen.map((row) => modelOf(text(row.value), skus, titles)));
  })();
  const modelFromHeadings = agreed(
    headings.map((heading) => {
      const candidate = headingModel(heading);
      return candidate ? modelOf(candidate, skus, titles) : undefined;
    })
  );
  const modelFromTitle = (() => {
    const fromCode = modelOf(named.model, skus, titles);
    if (fromCode) return fromCode;
    const title = tidy(named.name || shownTitle);
    if (!title) return undefined;
    const labelled = MODEL_HEADING.exec(title) ?? MODEL_HEADING_SPACED.exec(title);
    const candidate = labelled?.[1]?.trim();
    return candidate ? modelOf(candidate, skus, titles) : undefined;
  })();
  const explicit = models.some(Boolean)
    ? (agreed(models) ?? modelFromRows ?? modelFromHeadings ?? modelOf(text(page.ogModel), skus, titles) ?? modelFromTitle)
    : (modelOf(text(page.ogModel), skus, titles) ?? modelFromRows ?? modelFromHeadings ?? modelFromTitle);
  // A shop's SKU or stock number is never a model number; only the model or MPN the page actually names is used.
  put('modelNumber', explicit);

  const structured = products.flatMap((product) => rowsOf(product.specs)).map((row) =>
    factFromSpec(text(row.name), text(row.value), text(row.unit))
  );
  const dom = visible.map((row) => factFromSpec(text(row.name), text(row.value), text(row.unit)));
  const rootColour = products.map((product) => factFromSpec('Colour', text(product.color)).colour);
  const rootSize = products.map((product) => factFromSpec('Size', text(product.size)).size);
  const metaColour = factFromSpec('Colour', text(page.ogColor)).colour;
  const metaSize = factFromSpec('Size', text(page.ogSize)).size;
  const attributes = isRow(page.attributes) ? page.attributes : {};
  const attrColour = factFromSpec('Colour', text(attributes.color)).colour;
  const attrSize = factFromSpec('Size', text(attributes.size)).size;

  const fromTitle = titleFacts(shownTitle);
  const descriptions = [...products.map((product) => text(product.description)), text(page.description)]
    .filter((value) => value !== '')
    .filter((value, index, all) => all.indexOf(value) === index)
    .join(' ')
    .slice(0, 2000);
  const hints = listingHints({ title: shownTitle, description: descriptions, url });
  if (!facts.brand) {
    const specBrand = agreed(
      [...structured.map((row) => row.brand), ...dom.map((row) => row.brand)]
        .filter((value): value is string => Boolean(value))
        .map((value) => guardBrand(value, { url, name: shownTitle }))
    );
    if (specBrand) {
      facts.brand = specBrand;
    } else if (hints.facts.brand) {
      facts.brand = hints.facts.brand;
      inferred.add('brand');
    }
  }

  choose('colour', [
    { values: [...rootColour, ...structured.map((row) => row.colour)] },
    { values: [metaColour] },
    { values: dom.map((row) => row.colour) },
    { values: [attrColour] },
    { values: [hints.facts.colour], inferred: true },
  ]);
  choose('size', [
    { values: [...rootSize, ...structured.map((row) => row.size)] },
    { values: [metaSize] },
    { values: dom.map((row) => row.size) },
    { values: [attrSize] },
    { values: [hints.facts.size], inferred: true },
  ]);
  choose('screenSize', [
    { values: structured.map((row) => row.screenSize) },
    { values: dom.map((row) => row.screenSize) },
  ]);
  choose('compatibleWith', [
    { values: structured.map((row) => row.compatibleWith) },
    { values: dom.map((row) => row.compatibleWith) },
    { values: [hints.facts.compatibleWith], inferred: true },
  ]);
  choose('capacity', [
    { values: structured.map((row) => row.capacity), inferred: listing },
    { values: dom.map((row) => row.capacity), inferred: listing },
    { values: [fromTitle.capacity], inferred: listing },
    { values: [hints.facts.capacity], inferred: true },
  ]);
  choose('storage', [
    { values: structured.map((row) => row.storage) },
    { values: dom.map((row) => row.storage) },
  ]);
  choose('dimensions', [
    { values: structured.map((row) => row.dimensions) },
    { values: dom.map((row) => row.dimensions) },
  ]);
  choose('weight', [
    { values: structured.map((row) => row.weight) },
    { values: dom.map((row) => row.weight) },
  ]);
  choose('power', [
    { values: structured.map((row) => row.power) },
    { values: dom.map((row) => row.power) },
    { values: [fromTitle.power] },
    { values: [hints.facts.power], inferred: true },
  ]);
  choose('voltage', [
    { values: structured.map((row) => row.voltage) },
    { values: dom.map((row) => row.voltage) },
    { values: [fromTitle.voltage] },
  ]);
  choose('energyRating', [
    { values: structured.map((row) => row.energyRating) },
    { values: dom.map((row) => row.energyRating) },
    { values: [fromTitle.energyRating] },
  ]);
  if (inferred.size > 0) facts.inferred = FACT_KEYS.filter((key) => inferred.has(key));
  return facts;
}
