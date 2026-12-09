const EDGE = /^[\s"'`“”‘’.,;:!?()[\]{}<>|]+|[\s"'`“”‘’.,;:!?()[\]{}<>|]+$/g;

/** Drops surrounding whitespace and punctuation. A hyphen or slash inside the value stays. */
export function tidy(value: string): string {
  let text = value.replace(/\s+/g, ' ').trim();
  for (let i = 0; i < 4; i += 1) {
    const next = text.replace(EDGE, '').trim();
    if (next === text) break;
    text = next;
  }
  return text;
}

const RETAILER =
  'nordstrom(?:\\s+rack)?|amazon(?:\\.com)?|walmart|ebay|target|sephora|mecca|myer|david\\s+jones|farfetch|net-?a-porter|ssense|mr\\.?\\s*porter|stockx|goat|bloomingdale\'?s?|neiman(?:\\s+marcus)?|saks(?:\\s+fifth\\s+avenue)?|selfridges|harrods|boots|ulta|cult\\s+beauty|space\\s*nk|best\\s*buy|jb\\s*hi-?fi|harvey\\s*norman|chemist\\s*warehouse|priceline|iherb|lookfantastic|asos|the\\s+iconic';

/**
 * A catalog title with the shop name and a trailing size taken off.
 * "Y Eau de Parfum at Nordstrom, Size 100ml" becomes the product name plus "100ml".
 */
export function productTitleParts(value: string): { title: string; size?: string } {
  const collapsed = value.replace(/\s+/g, ' ').trim();
  const sizeMatch = collapsed.match(/(?:,|\s)\s*(?:size|sz)\s+([0-9][^,|]*)\s*$/i);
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
  return { title: tidy(title), ...(size ? { size } : {}) };
}

/** The product name without a retailer tail. */
export function cleanProductTitle(value: string): string {
  return productTitleParts(value).title;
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
