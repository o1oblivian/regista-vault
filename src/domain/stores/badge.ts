/**
 * Offline store badges and badges derived from a shop's own name or link. A known shop keeps a curated
 * monogram and colour; any other shop in any script still gets a deterministic two-character monogram and
 * a deterministic dark colour, so a badge is never blank. Favicons are optional: only an already-cached
 * favicon is returned by `cachedFaviconFor`, while `faviconUrlForDomain` gives the remote address for a caller
 * that chooses to fill the cache.
 */

import { escapeHtml } from '@/lib/htmlText';

export interface StoreBadge {
  monogram: string;
  color: string;
  ink: string;
  /** Curated wordmark badge. Unknown shops use a store/globe icon instead of a guessed monogram pill. */
  known: boolean;
}

const KNOWN: Readonly<Record<string, Omit<StoreBadge, 'known'>>> = {
  'The Good Guys': { monogram: 'GG', color: '#D71920', ink: '#FFFFFF' },
  'JB Hi-Fi': { monogram: 'JB', color: '#FFE600', ink: '#111111' },
  'Harvey Norman': { monogram: 'HN', color: '#1B3F94', ink: '#FFFFFF' },
  Myer: { monogram: 'MY', color: '#111111', ink: '#FFFFFF' },
  'David Jones': { monogram: 'DJ', color: '#111111', ink: '#FFFFFF' },
  Apple: { monogram: 'A', color: '#111111', ink: '#FFFFFF' },
  Amazon: { monogram: 'AZ', color: '#FF9900', ink: '#111111' },
  'Amazon AU': { monogram: 'AZ', color: '#FF9900', ink: '#111111' },
  Bunnings: { monogram: 'B', color: '#0B3D2E', ink: '#FFFFFF' },
  Officeworks: { monogram: 'OW', color: '#E4002B', ink: '#FFFFFF' },
  Kmart: { monogram: 'K', color: '#E31837', ink: '#FFFFFF' },
  Target: { monogram: 'T', color: '#CC0000', ink: '#FFFFFF' },
  'Big W': { monogram: 'BW', color: '#0072CE', ink: '#FFFFFF' },
  'Bing Lee': { monogram: 'BL', color: '#003DA5', ink: '#FFFFFF' },
  'Appliances Online': { monogram: 'AO', color: '#D50032', ink: '#FFFFFF' },
  Costco: { monogram: 'C', color: '#E31837', ink: '#FFFFFF' },
  Catch: { monogram: 'CT', color: '#FF4F00', ink: '#FFFFFF' },
  eBay: { monogram: 'eB', color: '#0064D2', ink: '#FFFFFF' },
  Samsung: { monogram: 'S', color: '#1428A0', ink: '#FFFFFF' },
  'Best Buy': { monogram: 'BB', color: '#0046BE', ink: '#FFFFFF' },
  Walmart: { monogram: 'W', color: '#0071CE', ink: '#FFFFFF' },
  IKEA: { monogram: 'IK', color: '#0058A3', ink: '#FFFFFF' },
  'The Home Depot': { monogram: 'HD', color: '#F96302', ink: '#FFFFFF' },
  "Lowe's": { monogram: 'LW', color: '#004990', ink: '#FFFFFF' },
  Newegg: { monogram: 'NE', color: '#F5A623', ink: '#111111' },
  Currys: { monogram: 'CU', color: '#5A2D82', ink: '#FFFFFF' },
  Argos: { monogram: 'AR', color: '#DA291C', ink: '#FFFFFF' },
  'John Lewis': { monogram: 'JL', color: '#0A5E3D', ink: '#FFFFFF' },
  Tesco: { monogram: 'TE', color: '#00539F', ink: '#FFFFFF' },
  MediaMarkt: { monogram: 'MM', color: '#E2001A', ink: '#FFFFFF' },
  Fnac: { monogram: 'FN', color: '#E2231A', ink: '#FFFFFF' },
  Carrefour: { monogram: 'CA', color: '#004E9F', ink: '#FFFFFF' },
  Flipkart: { monogram: 'FK', color: '#2874F0', ink: '#FFFFFF' },
  Croma: { monogram: 'CR', color: '#0057A8', ink: '#FFFFFF' },
  Lazada: { monogram: 'LZ', color: '#F57224', ink: '#FFFFFF' },
  Shopee: { monogram: 'SP', color: '#EE4D2D', ink: '#FFFFFF' },
  Tokopedia: { monogram: 'TP', color: '#42B549', ink: '#FFFFFF' },
  Rakuten: { monogram: 'RT', color: '#BF0000', ink: '#FFFFFF' },
  'Yodobashi Camera': { monogram: 'YO', color: '#E60012', ink: '#FFFFFF' },
  'Bic Camera': { monogram: 'BC', color: '#E60012', ink: '#FFFFFF' },
  'Mercado Libre': { monogram: 'ML', color: '#FFE600', ink: '#111111' },
  'Mercado Livre': { monogram: 'ML', color: '#FFE600', ink: '#111111' },
  Falabella: { monogram: 'FA', color: '#2A6E3F', ink: '#FFFFFF' },
  Noon: { monogram: 'NO', color: '#FEEE00', ink: '#111111' },
  'Sharaf DG': { monogram: 'SD', color: '#E31E24', ink: '#FFFFFF' },
  Takealot: { monogram: 'TA', color: '#0A4FA0', ink: '#FFFFFF' },
  AliExpress: { monogram: 'AX', color: '#FF4747', ink: '#FFFFFF' },
  Temu: { monogram: 'TM', color: '#FB7701', ink: '#FFFFFF' },
  Shein: { monogram: 'SH', color: '#111111', ink: '#FFFFFF' },
  Etsy: { monogram: 'ET', color: '#F1641E', ink: '#FFFFFF' },
  Alibaba: { monogram: 'AL', color: '#FF6A00', ink: '#FFFFFF' },
  Sony: { monogram: 'SO', color: '#111111', ink: '#FFFFFF' },
  LG: { monogram: 'LG', color: '#A50034', ink: '#FFFFFF' },
  Panasonic: { monogram: 'PA', color: '#0058A9', ink: '#FFFFFF' },
  Dyson: { monogram: 'DY', color: '#5C2D91', ink: '#FFFFFF' },
  Anker: { monogram: 'AN', color: '#00A7E1', ink: '#FFFFFF' },
  Belkin: { monogram: 'BE', color: '#111111', ink: '#FFFFFF' },
  Dell: { monogram: 'DE', color: '#007DB8', ink: '#FFFFFF' },
  HP: { monogram: 'HP', color: '#0096D6', ink: '#FFFFFF' },
  Lenovo: { monogram: 'LE', color: '#E2231A', ink: '#FFFFFF' },
  Asus: { monogram: 'AS', color: '#00539B', ink: '#FFFFFF' },
  Acer: { monogram: 'AC', color: '#83B81A', ink: '#111111' },
  Microsoft: { monogram: 'MS', color: '#00A4EF', ink: '#111111' },
  Nike: { monogram: 'NK', color: '#111111', ink: '#FFFFFF' },
  Adidas: { monogram: 'AD', color: '#111111', ink: '#FFFFFF' },
  Uniqlo: { monogram: 'UN', color: '#FF0000', ink: '#FFFFFF' },
};

const SEGMENTER =
  typeof Intl !== 'undefined' && 'Segmenter' in Intl
    ? new Intl.Segmenter(undefined, { granularity: 'grapheme' })
    : null;

function graphemes(text: string): string[] {
  if (SEGMENTER) return Array.from(SEGMENTER.segment(text), (part) => part.segment);
  return Array.from(text);
}

/** Deterministic monogram in any script: Latin names use initials, other scripts use the first two graphemes. */
export function storeMonogram(name: string): string {
  const cleaned = name.normalize('NFC').trim();
  if (cleaned === '') return '·';
  const words = cleaned
    .split(/[\s\-_/&.,|:;]+/u)
    .map((word) => word.replace(/[^\p{L}\p{N}]+/gu, ''))
    .filter((word) => word !== '');
  if (words.length === 0) {
    const first = graphemes(cleaned).slice(0, 2).join('');
    return first === '' ? '·' : first;
  }
  const allLatin = words.every((word) => /^[\p{Script=Latin}\p{N}]/u.test(word));
  if (allLatin) {
    if (words.length >= 2) {
      const initials = words
        .slice(0, 2)
        .map((word) => graphemes(word)[0] ?? '')
        .join('');
      const upper = initials.toLocaleUpperCase();
      return upper === '' ? '·' : upper;
    }
    const first = words[0] ?? '';
    const pair = graphemes(first).slice(0, 2).join('');
    return pair === '' ? '·' : pair.toLocaleUpperCase();
  }
  const first = words[0] ?? '';
  const pair = graphemes(first).slice(0, 2).join('');
  return pair === '' ? '·' : pair.toLocaleUpperCase();
}

function hashText(text: string): number {
  let hash = 2166136261;
  for (const character of text.normalize('NFC')) {
    hash ^= character.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/** Curated colours for known shops, otherwise a deterministic dark colour for any name in any script. */
export function storeBadgeColors(name: string): { color: string; ink: string } {
  const known = KNOWN[name.trim()];
  if (known) return { color: known.color, ink: known.ink };
  const hue = hashText(name.trim()) % 360;
  return { color: `hsl(${hue}, 56%, 34%)`, ink: '#FFFFFF' };
}

/** A badge for any shop name: curated wordmark for known shops, icon fallback for unknown ones. */
export function storeBadge(name: string): StoreBadge {
  const known = KNOWN[name.trim()];
  const colors = storeBadgeColors(name);
  return {
    monogram: known?.monogram ?? storeMonogram(name),
    color: colors.color,
    ink: colors.ink,
    known: Boolean(known),
  };
}

/** HTML badge for a shop. Known shops get their curated mark; anything else gets a store/globe icon, not initials. */
export function storeBadgeHtml(store: string): string {
  const badge = storeBadge(store);
  if (badge.known) {
    return `<span class="store-badge" style="background-color:${badge.color};color:${badge.ink}">${escapeHtml(badge.monogram)}</span>`;
  }
  return '<svg class="store-badge store-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9h16v11H4z"/><path d="M3 9l2-5h14l2 5"/><path d="M9 20v-6h6v6"/></svg>';
}

/** Lower-case host without `www.` for an http(s) URL or a bare domain typed into the shop field. */
export function sourceDomain(source: string | undefined): string | undefined {
  const trimmed = (source ?? '').trim();
  if (trimmed === '') return undefined;
  const looksLikeUrl = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed);
  const looksLikeHost = !/\s/.test(trimmed) && trimmed.includes('.');
  if (!looksLikeUrl && !looksLikeHost) return undefined;
  const candidate = looksLikeUrl ? trimmed : `https://${trimmed.replace(/^\/+/, '')}`;
  try {
    const url = new URL(candidate);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return undefined;
    const host = url.hostname.toLowerCase().replace(/^www\./, '').replace(/\.$/, '');
    return host === '' ? undefined : host;
  } catch {
    return undefined;
  }
}

const REMOTE_FAVICON = (domain: string) =>
  `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64`;

export function faviconUrlForDomain(domain: string): string {
  return REMOTE_FAVICON(domain);
}

const cachedFavicons = new Map<string, string>();

/** Records a favicon URI that was already fetched and cached on the device, keyed by the source's domain. */
export function rememberCachedFavicon(source: string, uri: string): void {
  const domain = sourceDomain(source);
  if (domain && uri.trim() !== '') cachedFavicons.set(domain, uri.trim());
}

export function cachedFaviconFor(source: string | undefined): string | undefined {
  const domain = sourceDomain(source);
  return domain ? cachedFavicons.get(domain) : undefined;
}

/** The online favicon address for a source URL, if its domain can be read. Never needed for the offline badge. */
export function faviconUrlForSource(source: string | undefined): string | undefined {
  const domain = sourceDomain(source);
  return domain ? REMOTE_FAVICON(domain) : undefined;
}

/** The Source URL kept in an item's spec rows, whatever case the key was saved with. */
export function sourceUrlFromSpecs(specs: Readonly<Record<string, string>> | undefined): string | undefined {
  if (!specs) return undefined;
  for (const [key, value] of Object.entries(specs)) {
    if (key.trim().toLowerCase() === 'source' && value.trim() !== '') return value.trim();
  }
  return undefined;
}

/** The Source URL from a form's spec rows, using the shared spec key matching. */
export function sourceUrlFromRows(rows: readonly { key: string; value: string }[]): string | undefined {
  for (const row of rows) {
    if (row.key.trim().toLowerCase() === 'source' && row.value.trim() !== '') return row.value.trim();
  }
  return undefined;
}

/** Clears the in-memory favicon cache. For tests only. */
export function clearFaviconCacheForTests(): void {
  cachedFavicons.clear();
}
