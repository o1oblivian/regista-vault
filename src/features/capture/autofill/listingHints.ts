import { tidy } from '@/features/catalog/online/textClean';

import { guardBrand } from './fieldGuards';
import { factFromSpec, flat, type FactKey, type ItemFacts } from './itemFacts';

/** Words that describe a product or a filler adjective rather than naming its maker. */
const GENERIC_TITLE_WORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'for', 'with', 'from', 'by', 'fits', 'fit', 'compatible', 'suits', 'replacement',
  'new', 'original', 'genuine', 'universal', 'premium', 'heavy', 'duty', 'clear', 'black', 'white', 'silver', 'grey',
  'gray', 'gold', 'red', 'blue', 'green', 'pink', 'purple', 'orange', 'yellow', 'brown', 'titanium', 'cream', 'graphite',
  'magnetic', 'wireless', 'portable', 'mini', 'pro', 'max', 'plus', 'ultra', 'smart', 'digital', 'electric', 'cordless',
  'phone', 'mobile', 'cell', 'smartphone', 'handset', 'tablet', 'laptop', 'computer', 'pc', 'camera', 'printer', 'tv',
  'monitor', 'speaker', 'headphones', 'earphones', 'watch', 'charger', 'cable', 'adapter', 'adaptor', 'case', 'cover',
  'battery', 'powerwall', 'inverter', 'solar', 'storage', 'power', 'bank', 'home', 'unit', 'kit', 'tool', 'tools', 'device',
  'accessory', 'accessories', 'screen', 'protector', 'glass', 'mount', 'stand', 'holder', 'keyboard', 'mouse',
  'side', 'by', 'fridge', 'refrigerator', 'freezer', 'washer', 'washing', 'machine', 'dryer', 'dishwasher', 'oven',
  'microwave', 'kettle', 'toaster', 'blender', 'vacuum', 'cleaner', 'heater', 'cooler', 'fan', 'aircon', 'conditioner',
  'usb', 'usbc', 'type', 'desktop', 'products', 'product', 'collections', 'collection', 'categories', 'category',
  'items', 'item', 'shop', 'store', 'catalog', 'catalogue', 'browse', 'search', 'deals',
]);

// A device family or connector standard, so a generic phrase like "it" or "most items" is never taken as compatibility.
const DEVICE_HINT =
  /\b(?:galaxy|iphone|ipad|ipod|pixel|android|ios|mac(?:book)?|usb[\s-]?c|type[\s-]?c|micro[\s-]?usb|lightning|bluetooth|airpods?|buds|phones?|tablets?|laptops?|computers?|watches?|fold|flip|tv|monitors?|camera|consoles?|playstation|xbox|switch|devices?|series)\b/i;

const COMPATIBLE_PHRASE = /(?:compatible\s+(?:with|for)|works?\s+with|designed\s+for|made\s+for|for\s+use\s+with)\s+([^.;\n]{2,100})/gi;
const CONNECTOR_STANDARD = /\b(?:USB[\s-]?C|Type[\s-]?C)(?:\s*\/\s*(?:USB[\s-]?C|Type[\s-]?C))?\s+(?:devices?|phones?|tablets?|laptops?|ports?)\b/gi;
const GALAXY_FAMILY =
  /\b(?:Samsung\s+)?Galaxy\s+(?:S\s*\/\s*Z\s*Fold\s*\/\s*Z\s*Flip|Z\s*Fold\s*\/\s*Z\s*Flip|Z\s*Fold|Z\s*Flip|S(?![A-Za-z0-9]))(?:\s+series)?\b/gi;

/** A known maker named in a typed item name, when it is the obvious one. Empty when the name is ambiguous. */
export function brandFromItemName(name: string): string | undefined {
  if (tidy(name) === '') return undefined;
  return brandFromTitle(name, '');
}

function displayBrand(raw: string): string {
  if (raw === raw.toUpperCase() && raw.length <= 3) return raw;
  if (raw === raw.toUpperCase() || raw === raw.toLowerCase()) {
    return (raw.charAt(0).toLocaleUpperCase() + raw.slice(1).toLocaleLowerCase()).trim();
  }
  return raw;
}

function brandFromTitle(title: string, url: string): string | undefined {
  const cleaned = tidy(title);
  const head = cleaned.split(/\s*[|–—]\s*/)[0] ?? cleaned;
  const words = head.split(/\s+/).slice(0, 5);
  for (let index = 0; index < words.length; index += 1) {
    const raw = words[index] ?? '';
    if (/^(?:for|with|fits?|compatible|suits?)$/i.test(raw)) return undefined;
    const token = raw.replace(/^[^\p{L}]+|[^\p{L}'’-]+$/gu, '');
    if (token === '' || !/\p{L}/u.test(token)) continue;
    if (GENERIC_TITLE_WORDS.has(flat(token))) continue;
    // A model code or capacity at the front (G8, 45W, 128GB) does not name a maker.
    if (/\d/.test(token) || token.length > 20) return undefined;
    if (token.length <= 2 && raw !== raw.toUpperCase()) return undefined;
    return guardBrand(displayBrand(token), { url, name: cleaned });
  }
  return undefined;
}

const POWER_IN_TEXT = /(?<![\w./-])(\d+(?:[.,]\d+)?)\s*(k?w)(?:atts?)?(?![a-z])/gi;
const CAPACITY_IN_TEXT =
  /(?<![\w./-])(\d+(?:[.,]\d+)?)\s*(kwh|mwh|wh|mah|ah|litres?|liters?|ltrs?|ml|l)(?![a-z])(?!\s*(?:\/\s*(?:year|yr|annum|a|pa|p\.?\s*a\.?)|(?:per|a)\s+(?:year|annum))\b)/gi;
const CONSUMPTION_BEFORE = /\b(?:consumption|usage|annual|yearly|per\s+year|per\s+annum|energy\s+label)\b[^.]*$/i;

function uniqueUnit(
  copy: string,
  pattern: RegExp,
  name: 'Power' | 'Capacity',
  skip?: (text: string, at: number) => boolean
): string | undefined {
  const values = new Set<string>();
  for (const match of copy.matchAll(pattern)) {
    const at = match.index ?? 0;
    if (skip?.(copy, at)) continue;
    const found = factFromSpec(name, `${match[1] ?? ''}${match[2] ?? ''}`);
    const value = name === 'Power' ? found.power : found.capacity;
    if (value) values.add(value);
  }
  return values.size === 1 ? [...values][0] : undefined;
}

/** The single wattage stated in a title, bullet list or prose line, as watts. Compact units (`1200W`, `10kW`) work too. */
export function powerFromText(copy: string): string | undefined {
  return uniqueUnit(copy, POWER_IN_TEXT, 'Power');
}

/**
 * The single energy or volume capacity stated in a title, bullet list or prose line. Compact units (`13.5kWh`,
 * `450L`) work too. Annual/periodic consumption is excluded by both the unit suffix and the label before it.
 */
export function capacityFromText(copy: string): string | undefined {
  return uniqueUnit(copy, CAPACITY_IN_TEXT, 'Capacity', (text, at) => {
    const before = text.slice(Math.max(0, at - 48), at);
    return CONSUMPTION_BEFORE.test(before);
  });
}

function pushPhrase(phrases: { at: number; text: string }[], at: number, raw: string): void {
  const text = tidy(raw)
    .replace(/^the\s+/i, '')
    .replace(/[,;:\s]+$/, '');
  if (text.length < 2 || text.length > 90 || !/\p{L}/u.test(text) || !DEVICE_HINT.test(text)) return;
  if (phrases.some((phrase) => flat(phrase.text) === flat(text))) return;
  phrases.push({ at, text });
}

/** Clear device-family and connector phrases from a title or description. Never adds a model number of its own. */
function compatibilityFromCopy(copy: string): string | undefined {
  const phrases: { at: number; text: string }[] = [];
  for (const match of copy.matchAll(COMPATIBLE_PHRASE)) {
    const at = match.index ?? 0;
    pushPhrase(phrases, at, match[1] ?? '');
  }
  for (const pattern of [GALAXY_FAMILY, CONNECTOR_STANDARD]) {
    pattern.lastIndex = 0;
    for (const match of copy.matchAll(pattern)) {
      const at = match.index ?? 0;
      const text = tidy(match[0] ?? '');
      // A family already inside a longer "Compatible with ..." phrase is not listed twice.
      if (phrases.some((phrase) => flat(phrase.text).includes(flat(text)))) continue;
      pushPhrase(phrases, at, text);
    }
  }
  phrases.sort((left, right) => left.at - right.at);
  const kept: string[] = [];
  let total = 0;
  for (const phrase of phrases) {
    const extra = kept.length === 0 ? phrase.text.length : phrase.text.length + 2;
    if (total + extra > 90) continue;
    kept.push(phrase.text);
    total += extra;
  }
  return kept.length > 0 ? kept.join(', ') : undefined;
}

function explicitColour(copy: string): string | undefined {
  const match = /\bcolou?r\s*[:\-]\s*([A-Za-z][A-Za-z /-]{0,30}?)(?=\s*(?:[,;|]|\.(?:\s|$)|$))/i.exec(copy);
  return match?.[1] ? factFromSpec('Colour', match[1]).colour : undefined;
}

function explicitSize(copy: string): string | undefined {
  const match = /(?<!screen\s)(?<!display\s)\b(?:(?:product\s+)?size|(?:cable\s+)?length)\s*[:\-]\s*([A-Za-z0-9][A-Za-z0-9 .,/x×-]{0,20}?)(?=\s*(?:[,;|]|\.(?:\s|$)|$))/i.exec(copy);
  return match?.[1] ? factFromSpec('Size', match[1]).size : undefined;
}

/**
 * Fallbacks for a listing whose spec table is missing or empty: a brand named at the front of the title, explicit
 * compatibility phrases, and explicit "Colour:"/"Size:" labels in copy. Everything returned is marked inferred.
 */
export function listingHints(input: { title: string; description: string; url: string }): {
  facts: ItemFacts;
  inferred: FactKey[];
} {
  const facts: ItemFacts = {};
  const inferred: FactKey[] = [];
  const add = (key: FactKey, value: string | undefined) => {
    if (!value) return;
    facts[key] = value;
    inferred.push(key);
  };
  const title = tidy(input.title);
  const description = tidy(input.description);
  const copy = `${title}. ${description}`;
  add('brand', brandFromTitle(title, input.url));
  add('compatibleWith', compatibilityFromCopy(copy));
  add('colour', explicitColour(copy));
  add('size', explicitSize(copy));
  add('power', powerFromText(description) ?? powerFromText(title));
  add('capacity', capacityFromText(description) ?? capacityFromText(title));
  return { facts, inferred };
}
