import { cleanPageDetails, stripTrackingParams } from '@/features/catalog/online/pageImage';
import { tidy } from '@/features/catalog/online/textClean';

import { guardBrand } from './fieldGuards';
import { agreed, factFromSpec, flat, type FactKey, type ItemFacts } from './itemFacts';

const SEARCH_HOST = /^(?:www\.|m\.|images\.)?(?:google|bing|duckduckgo|yahoo|ecosia|startpage)\.[a-z.]+$|^search\./i;

/** A page of search results describes many products, so nothing on it is taken as this item's. */
export function isSearchPage(url: string): boolean {
  try {
    return SEARCH_HOST.test(new URL(url).hostname);
  } catch {
    return true;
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
function modelOf(value: string, sku: string, titles: string): string | undefined {
  if (value.length < 2 || value.length > 40 || !/\d/.test(value) || /^\d{12,14}$/.test(value)) return undefined;
  return flat(value) === flat(sku) && !flat(titles).includes(flat(value)) ? undefined : value;
}

const HOLDS_LITRES_OR_KILOS =
  /\b(?:fridge|refrigerator|freezer|oven|microwave|air fryer|cooker|kettle|washer|washing machine|dryer|hot water|dehumidifier)\b/i;
const GIVES_POWER_OUT = /\b(?:charger|adapt[eo]r|power bank|solar|inverter|generator|converter|transformer|speaker|soundbar|amplifier|equivalent)\b/i;

/** Ratings named in the title, as in "LG 635L Fridge". Used only when there is one such figure and no accessory. */
function titleFacts(title: string): ItemFacts {
  if (/\bfor\b/i.test(title)) return {};
  const only = (pattern: RegExp) => {
    const found = [...title.matchAll(pattern)];
    return found.length === 1 ? (found[0]?.[0] ?? '') : '';
  };
  const facts: ItemFacts = {};
  if (HOLDS_LITRES_OR_KILOS.test(title)) {
    Object.assign(facts, factFromSpec('Capacity', only(/(?<![\w./-])\d+(?:\.\d+)?\s?(?:l|litres?|liters?|kg)\b/gi)));
  }
  if (!GIVES_POWER_OUT.test(title)) {
    Object.assign(facts, factFromSpec('Power', only(/(?<![\w./-])\d+(?:\.\d+)?\s?k?w\b/gi)));
    Object.assign(facts, factFromSpec('Voltage', only(/(?<![\w./-])\d+(?:-\d+)?\s?v\b/gi)));
  }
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
  const products = mainProduct(rowsOf(page.products), titles);
  // Its cleaning finds a code in brackets, and the maker's own site when the product is named after it.
  const named = cleanPageDetails({ name: typeof page.ogTitle === 'string' && page.ogTitle ? page.ogTitle : text(page.title), url });

  const facts: ItemFacts = { source: stripTrackingParams(url) };
  const put = (key: FactKey, value: string | undefined) => {
    if (value) facts[key] = value;
  };
  const brands = products.map((product) => {
    const name = text(product.name);
    const manufacturer = text(product.manufacturer);
    return guardBrand(text(product.brand), { url, name, manufacturer }) ?? guardBrand(manufacturer, { url, name });
  });
  const titled = guardBrand(text(page.ogBrand), { url, name: named.name }) ?? guardBrand(named.brand, { url, name: named.name });
  put('brand', brands.some(Boolean) ? agreed(brands) : titled);

  const models = products.map((product) => {
    const sku = text(product.sku);
    return modelOf(text(product.model), sku, titles) ?? modelOf(text(product.mpn), sku, titles);
  });
  // Spec lines read from the page itself, such as "SKU: 448798-01".
  const visible = rowsOf(page.visible);
  const labelled = (label: RegExp) =>
    agreed(visible.filter((row) => label.test(text(row.name))).map((row) => modelOf(text(row.value), '', titles)));
  const explicit = models.some(Boolean)
    ? agreed(models)
    : (modelOf(text(page.ogModel), '', titles) ??
      labelled(/^(?:model(?: (?:number|no\.?|code))?|mpn|manufacturer(?:'s)? part (?:number|no\.?))$/i) ??
      modelOf(named.model, '', titles));
  // The shop's SKU stands in only when the page lists no model number at all.
  put('modelNumber', models.some(Boolean) ? explicit : (explicit ?? labelled(/^sku$/i)));

  const specs = [...products.flatMap((product) => rowsOf(product.specs)), ...visible].map((row) =>
    factFromSpec(text(row.name), text(row.value), text(row.unit))
  );
  const fromTitle = titleFacts(shownTitle);
  for (const key of ['capacity', 'power', 'voltage', 'energyRating'] as const) {
    const stated = specs.map((row) => row[key]);
    // Two different figures in the specification stay unanswered; the title does not settle them.
    put(key, stated.some(Boolean) ? agreed(stated) : fromTitle[key]);
  }
  return facts;
}
