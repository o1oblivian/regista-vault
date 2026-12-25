import { decodeEntities } from '@/lib/htmlText';

const EDGE_CHARS = new Set([...'"\'`“”‘’.,;:!?()[]{}<>|']);
const OPENER_OF: Record<string, string> = { ')': '(', ']': '[', '}': '{', '>': '<' };

function countOf(text: string, char: string): number {
  return text.split(char).length - 1;
}

/** Trims punctuation off both ends, but keeps a closing bracket whose opener is inside: "Jazz (Black)". */
function trimEdges(value: string): string {
  let start = 0;
  let end = value.length;
  while (start < end && (EDGE_CHARS.has(value.charAt(start)) || /\s/.test(value.charAt(start)))) start += 1;
  while (end > start) {
    const char = value.charAt(end - 1);
    if (!EDGE_CHARS.has(char) && !/\s/.test(char)) break;
    const opener = OPENER_OF[char];
    if (opener) {
      const inside = value.slice(start, end);
      if (countOf(inside, opener) >= countOf(inside, char)) break;
    }
    end -= 1;
  }
  return value.slice(start, end);
}

/**
 * Drops surrounding whitespace and punctuation. A hyphen or slash inside the value stays, and so does a bracket
 * that closes one opened inside it. Character references such as `&amp;` and `&ndash;` are decoded first, so no
 * value that passes through here shows them.
 */
export function tidy(value: string): string {
  let text = decodeEntities(value).replace(/\s+/g, ' ').trim();
  for (let i = 0; i < 4; i += 1) {
    const next = trimEdges(text).trim();
    if (next === text) break;
    text = next;
  }
  return text;
}

const RETAILER =
  'nordstrom(?:\\s+rack)?|amazon(?:\\.com)?|walmart|ebay|target|sephora|mecca|myer|david\\s+jones|farfetch|net-?a-porter|ssense|mr\\.?\\s*porter|stockx|goat|bloomingdale\'?s?|neiman(?:\\s+marcus)?|saks(?:\\s+fifth\\s+avenue)?|selfridges|harrods|boots|ulta|cult\\s+beauty|space\\s*nk|best\\s*buy|jb\\s*hi-?fi|harvey\\s*norman|chemist\\s*warehouse|priceline|iherb|lookfantastic|asos|the\\s+iconic';

const RETAILER_ONLY = new RegExp(`^(?:the\\s+)?(?:${RETAILER})(?:\\s+(?:au|australia|us|usa|uk|store|online|marketplace))?$`, 'i');

/** True when the whole value is a known shop's name, and not a product or a maker. */
export function isRetailerName(value: string): boolean {
  return RETAILER_ONLY.test(tidy(value));
}

/** What separates the pieces of a page title. Only a spaced dash splits, so "Wi-Fi" and "T-Shirt" stay whole. */
const TITLE_SEPARATOR = /(\s*\|\s*|\s+[•·–—]\s+|\s+-\s+)/;

/**
 * Words a shop puts in a page title to rank, not to name the product: "Perfume Online Shopping", "Best
 * Fragrances", "Free Shipping". Each is a phrase, so a product that merely contains "best" or "online" is safe.
 */
const SEO_PHRASE = new RegExp(
  [
    'online\\s+(?:shopping|store|shop|retailer|boutique|catalogue|catalog)',
    'shop(?:ping)?\\s+online',
    'buy\\s+(?:online|now|today)',
    'order\\s+(?:online|now)',
    'official\\s+(?:site|store|website|stockist|retailer)',
    'free\\s+(?:shipping|delivery|returns?|postage)',
    '(?:best|great|low(?:est)?|cheap(?:est)?|top)\\s+(?:prices?|deals?|offers?|brands?|fragrances?|perfumes?|colognes?|sellers?)',
    '(?:perfumes?|fragrances?|colognes?|cosmetics?|skincare|makeup|watch(?:es)?|jewell?ery|sneakers?|shoes?|electronics?)\\s+(?:online|shop|store|outlet|warehouse|australia|usa|uk)',
    'home\\s*page',
    'welcome\\s+to',
    'new\\s+arrivals?',
    'on\\s+sale',
    'save\\s+\\d+\\s*%',
    '\\d+\\s*%\\s+off',
  ].join('|'),
  'i'
);

/** A short trailing piece that names a shop: "The Fragrance Shop", "Discount Perfume Outlet". */
const STORE_NAME = /^(?:\S+\s+){0,3}(?:shop|store|outlet|warehouse|emporium|boutique|mart)$/i;

function isSeoSegment(part: string, index: number): boolean {
  if (SEO_PHRASE.test(part)) return true;
  return index > 0 && STORE_NAME.test(part);
}

/**
 * A page title with the shop's search-engine text taken off, when a cleaner product title is left:
 * "Armani Beauty Stronger With You – Perfume Online Shopping | Best Fragrances" becomes "Armani Beauty Stronger
 * With You". A title that is nothing but such text is returned as it was.
 */
function withoutSeoText(title: string): string {
  // Split with the separators kept, so what stays reads as the page wrote it: a subtitle after a dash keeps its dash.
  const pieces = title.split(TITLE_SEPARATOR);
  const parts: { text: string; before: string }[] = [];
  for (let at = 0; at < pieces.length; at += 2) {
    const text = tidy(pieces[at] ?? '');
    if (text !== '') parts.push({ text, before: at === 0 ? '' : (pieces[at - 1] ?? ' ') });
  }
  if (parts.length < 2) return title;
  const kept = parts.filter((part, index) => !isSeoSegment(part.text, index));
  if (kept.length === 0 || kept.length === parts.length) return title;
  // "Saucony | Saucony Progrid Omni 9" names the brand twice. A piece wholly inside a longer kept one is dropped.
  const unique = kept.filter(
    (part, index) =>
      !kept.some((other, at) => at !== index && other.text.length > part.text.length && other.text.toLowerCase().includes(part.text.toLowerCase()))
  );
  return unique.map((part, index) => (index === 0 ? part.text : `${joiner(part.before)}${part.text}`)).join('');
}

/** A dash between two kept pieces stays as the page wrote it. A bar or a bullet was only a divider, so a space does. */
function joiner(separator: string): string {
  const mark = separator.trim();
  return /^[–—-]$/.test(mark) ? ` ${mark} ` : ' ';
}

/**
 * True when every piece of a title is shop or search-engine text: "Perfume Online Shopping | Best Fragrances".
 * Such a title names no product, so it must not stand in for one.
 */
export function isStoreBoilerplate(value: string): boolean {
  const pieces = decodeEntities(value).split(TITLE_SEPARATOR);
  const parts: string[] = [];
  for (let at = 0; at < pieces.length; at += 2) {
    const text = tidy(pieces[at] ?? '');
    if (text !== '') parts.push(text);
  }
  return parts.length > 0 && parts.every((part, index) => isSeoSegment(part, index));
}

/** Words a seller puts between a brand and its repeat: "Khadlaj Perfumes Khadlaj Shiyaaka Sky". */
const SELLER_WORDS = new Set([
  'perfume', 'perfumes', 'fragrance', 'fragrances', 'parfum', 'parfums', 'cosmetics', 'products', 'brand', 'brands',
  'official', 'collection', 'collections', 'store', 'shop', 'company', 'co', 'inc', 'ltd', 'llc', 'group',
]);

/** The brand said twice at the front of a seller's title, once with a word like "Perfumes" between. */
function withoutRepeatedBrand(words: readonly string[]): string[] {
  const lower = words.map((word) => word.toLowerCase());
  for (let size = Math.min(3, Math.floor((words.length - 1) / 2)); size >= 1; size -= 1) {
    const head = lower.slice(0, size).join(' ');
    for (let at = size + 1; at <= size + 2 && at + size <= words.length; at += 1) {
      if (lower.slice(at, at + size).join(' ') !== head) continue;
      if (lower.slice(size, at).every((word) => SELLER_WORDS.has(word))) return [...words.slice(0, size), ...words.slice(at + size)];
    }
  }
  // "Giorgio Armani Armani Code": a house name whose last word starts the product line. One copy goes, and the
  // front of the house name with it, as a brand field carries it. "Bora Bora Lounge" has nothing before its pair.
  for (let at = 2; at <= 3 && at < words.length - 1; at += 1) {
    if (lower[at] === lower[at - 1] && /[a-z]/.test(lower[at] ?? '')) return words.slice(at);
  }
  return [...words];
}

const SIZE_UNIT = '(?:ml|l|g|kg|oz|fl\\.?\\s*oz)';
/** "3.4 Ounce / 100 Ml": the metric half is the one kept. */
const SIZE_PAIR = /\b\d+(?:\.\d+)?\s*(?:fl\.?\s*)?(?:oz\.?|ounces?)\s*[/|]\s*(\d+(?:\.\d+)?)\s*(ml|l|g|kg)\b/i;
const SIZE_TAIL = new RegExp(`\\s+(\\d+(?:\\.\\d+)?\\s?${SIZE_UNIT})$`, 'i');
const LONG_TITLE = 60;

/**
 * A seller's keyword-packed title cut back to the product's name. "Khadlaj Perfumes Khadlaj Shiyaaka Sky 3.4 Ounce
 * / 100 Ml Eau De Parfum Spray Citrus, Aromatic, Floral, Woody Long-Lasting Fragrance For Unisex" becomes "Khadlaj
 * Shiyaaka Sky Eau De Parfum 100ml". It only acts on a title that is long, or that repeats its brand, and it gives
 * the original back rather than anything short of a name.
 */
export function compactTitle(title: string): { title: string; size?: string } {
  const original = title.replace(/\s+/g, ' ').trim();
  const words = original.split(' ');
  const deduped = withoutRepeatedBrand(words);
  const repeated = deduped.length !== words.length;
  let text = deduped.join(' ');
  if (!repeated && text.length <= LONG_TITLE) return { title: original };

  let size: string | undefined;
  text = text.replace(SIZE_PAIR, (_whole, amount: string, unit: string) => {
    size = `${amount}${unit.toLowerCase()}`;
    return ' ';
  });

  if (text.length > LONG_TITLE) {
    const parts = text.split(',');
    // "Citrus, Aromatic, Floral, Woody ...": a run of one-word items is a scent or feature list, and the word that
    // starts it belongs to the list. One or two longer clauses are cut at the comma, with the name left whole.
    const items = parts.slice(1, -1).filter((part) => part.trim().split(/\s+/).length === 1).length;
    if (parts.length >= 3 && items >= 2) text = (parts[0] ?? '').replace(/\s+\S+$/, '');
    else if (parts.length >= 2 && (parts[0] ?? '').trim().split(/\s+/).length >= 3) text = parts[0] ?? text;
  }

  text = text.replace(/\s+/g, ' ').trim();
  const tail = SIZE_TAIL.exec(text);
  if (tail) {
    size = size ?? (tail[1] ?? '').replace(/\s+/g, '');
    text = text.slice(0, tail.index).trim();
  }
  text = text
    .replace(/\s+(?:for\s+)?unisex$/i, '')
    .replace(/\b(Eau\s+de\s+(?:Parfum|Toilette|Cologne)|Parfum|Cologne|Perfume)\s+Spray\b/i, '$1')
    .replace(/[\s,;:-]+$/g, '')
    .trim();

  if (text.split(' ').length < 2 || text.toLowerCase().charAt(0) !== deduped.join(' ').toLowerCase().charAt(0)) return { title: original };
  return { title: text, ...(size ? { size } : {}) };
}

/**
 * A catalog title with the shop name and a trailing size taken off.
 * "Y Eau de Parfum at Nordstrom, Size 100ml" becomes the product name plus "100ml".
 */
export function productTitleParts(value: string): { title: string; size?: string } {
  const collapsed = withoutSeoText(decodeEntities(value).replace(/\s+/g, ' ').trim());
  // "Size 100ml" and "Size: 3.4 FL Oz, Swy Absolu". Anything after the size is a catalog tail, not the name.
  const sizeMatch = collapsed.match(/(?:,|\s)\s*(?:size|sz)\s*:?\s*([0-9][^,|]*)/i);
  const size = sizeMatch?.[1] ? tidy(sizeMatch[1]) : undefined;
  let title = sizeMatch?.index !== undefined ? collapsed.slice(0, sizeMatch.index) : collapsed;
  const atRetailer = new RegExp(`\\s+(?:at|on|from|via)\\s+(?:the\\s+)?(?:${RETAILER})\\b.*$`, 'i');
  const tailRetailer = new RegExp(
    `\\s*(?:[|•·–—]\\s*|\\s-\\s|,\\s+)(?:buy\\s+)?(?:at\\s+|on\\s+|from\\s+|via\\s+)?(?:the\\s+)?(?:${RETAILER})\\b.*$`,
    'i'
  );
  const site = /\s*[|•·–—-]\s*(?:https?:\/\/)?(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)+\.(?:com|com\.au|co\.uk|net|org|store)\b.*$/i;
  for (let pass = 0; pass < 3; pass += 1) {
    const next = tidy(title.replace(atRetailer, '').replace(tailRetailer, '').replace(site, ''));
    if (next === title) break;
    title = next;
  }
  const compact = compactTitle(tidy(title));
  const kept = size ?? compact.size;
  return { title: tidy(compact.title), ...(kept ? { size: kept } : {}) };
}

/** The product name without a retailer tail. */
export function cleanProductTitle(value: string): string {
  return productTitleParts(value).title;
}

/**
 * Shortens `value` to `limit` without cutting a word in half. The cut moves back to the previous space.
 * A first word longer than the limit is kept whole: a name is never sliced mid-word.
 */
export function clipAtWord(value: string, limit: number, mark = '…'): string {
  const text = value.replace(/\s+/g, ' ').trim();
  if (text.length <= limit || limit < 1) return text;
  const room = Math.max(1, limit - mark.length);
  const head = text.slice(0, room);
  const space = head.lastIndexOf(' ');
  if (space > 0) return `${head.slice(0, space).trimEnd()}${mark}`;
  const nextSpace = text.indexOf(' ');
  const word = nextSpace === -1 ? text : text.slice(0, nextSpace);
  return `${word}${mark}`;
}

/** A web address or a raw query string. It is not an item name. */
export function looksLikeLocator(value: string): boolean {
  const text = value.trim();
  return (
    /^https?:\/\//i.test(text) ||
    /^[a-z0-9.-]+\.[a-z]{2,}([/?#]|$)/i.test(text) ||
    /[?&][a-z0-9_]+=/i.test(text) ||
    /^[a-z0-9_]+=[^&\s]+(&|$)/i.test(text)
  );
}
