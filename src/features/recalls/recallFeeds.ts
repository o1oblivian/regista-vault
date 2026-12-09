import { ALL_SOURCES, trimSummary, type Recall, type RecallSource } from './recalls';

const TIMEOUT_MS = 10_000;

/** Where each direct feed lives. The ACCC feed refuses some networks, which is why a failure there is never fatal. */
export const CPSC_URL = 'https://www.saferproducts.gov/RestWebServices/Recall';
export const ACCC_URL = 'https://www.productsafety.gov.au/rss/recalls.xml';
export const OPSS_URL =
  'https://www.gov.uk/api/search.json?filter_format=product_safety_alert_report_recall&order=-public_timestamp&count=100' +
  '&fields=title&fields=description&fields=link&fields=public_timestamp';

/** The agencies the phone can read itself when the worldwide feed is unreachable. */
export const DIRECT_SOURCES: readonly RecallSource[] = ['cpsc', 'accc', 'opss'];

export type FetchLike = (url: string, init?: { signal?: AbortSignal; headers?: Record<string, string> }) => Promise<{
  ok: boolean;
  status: number;
  text: () => Promise<string>;
}>;

function isoDay(value: unknown): string {
  if (typeof value !== 'string') return '';
  const direct = /^(\d{4}-\d{2}-\d{2})/.exec(value);
  if (direct) return direct[1] ?? '';
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? '' : parsed.toISOString().slice(0, 10);
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function names(list: unknown): string[] {
  if (!Array.isArray(list)) return [];
  return list.map((entry) => text((entry as { Name?: unknown } | null)?.Name)).filter((name) => name !== '');
}

/** Reads the CPSC recall JSON. Anything malformed is skipped, never thrown. */
export function parseCpsc(json: unknown): Recall[] {
  if (!Array.isArray(json)) return [];
  const out: Recall[] = [];
  for (const raw of json) {
    const entry = (raw ?? {}) as Record<string, unknown>;
    const number = text(entry.RecallNumber) || text(entry.RecallID);
    const title = text(entry.Title);
    if (number === '' || title === '') continue;
    const products = Array.isArray(entry.Products)
      ? (entry.Products as Record<string, unknown>[])
          .map((product) => ({ name: text(product?.Name), model: text(product?.Model) || undefined }))
          .filter((product) => product.name !== '' || product.model !== undefined)
      : [];
    out.push({
      id: `cpsc:${number}`,
      source: 'cpsc',
      country: 'US',
      title,
      summary: trimSummary(text(entry.Description)),
      url: text(entry.URL),
      date: isoDay(entry.RecallDate),
      hazard: names(entry.Hazards)[0],
      remedy: names(entry.Remedies)[0],
      products,
    });
  }
  return out;
}

function decode(value: string): string {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tag(block: string, name: string): string {
  const found = new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, 'i').exec(block);
  return found?.[1] ? decode(found[1]) : '';
}

/** Reads the ACCC Product Safety Australia RSS feed. The title doubles as the product name. */
export function parseAcccRss(xml: string): Recall[] {
  const out: Recall[] = [];
  for (const block of xml.match(/<item[\s>][\s\S]*?<\/item>/gi) ?? []) {
    const title = tag(block, 'title');
    const link = tag(block, 'link');
    if (title === '') continue;
    const id = tag(block, 'guid') || link || title;
    out.push({
      id: `accc:${id}`,
      source: 'accc',
      country: 'AU',
      title,
      summary: trimSummary(tag(block, 'description')),
      url: link,
      date: isoDay(tag(block, 'pubDate')),
      products: [{ name: title }],
    });
  }
  return out;
}

/** Reads the GOV.UK search results for UK OPSS notices. Anything malformed is skipped, never thrown. */
export function parseOpss(json: unknown): Recall[] {
  const results = (json as { results?: unknown } | null)?.results;
  if (!Array.isArray(results)) return [];
  const out: Recall[] = [];
  for (const raw of results) {
    const entry = (raw ?? {}) as Record<string, unknown>;
    const link = text(entry.link);
    const title = text(entry.title);
    if (link === '' || title === '') continue;
    const description = text(entry.description);
    out.push({
      id: `opss:${link}`,
      source: 'opss',
      country: 'GB',
      title,
      summary: trimSummary(description),
      url: link.startsWith('http') ? link : `https://www.gov.uk${link}`,
      date: isoDay(entry.public_timestamp),
      hazard: description || undefined,
      products: [{ name: title }],
    });
  }
  return out;
}

const SOURCE_IDS: ReadonlySet<string> = new Set(ALL_SOURCES);

/** What the `recall-feed` Edge Function returns for one notice. */
interface UnifiedRecall {
  id: string;
  agency: string;
  country: string;
  title: string;
  brand: string;
  model: string;
  hazard: string;
  remedy: string;
  publishedAt: string;
  url: string;
}

export interface GlobalFeed {
  recalls: Recall[];
  /** Agencies whose notices the feed carries. */
  agencies: RecallSource[];
}

/**
 * Reads the worldwide feed's JSON into notices. Returns null for anything that is not a feed, so the caller falls
 * back to the direct lists. Unreadable entries are skipped one by one.
 */
export function parseGlobalFeed(body: unknown): GlobalFeed | null {
  const feed = body as { recalls?: unknown; agencies?: unknown } | null;
  if (!feed || !Array.isArray(feed.recalls) || !Array.isArray(feed.agencies)) return null;

  const recalls: Recall[] = [];
  for (const raw of feed.recalls as Partial<UnifiedRecall>[]) {
    const id = text(raw?.id);
    const title = text(raw?.title);
    const agency = text(raw?.agency);
    if (id === '' || title === '' || !SOURCE_IDS.has(agency)) continue;
    const model = text(raw.model);
    recalls.push({
      id,
      source: agency as RecallSource,
      country: text(raw.country) || undefined,
      brand: text(raw.brand) || undefined,
      title,
      summary: '',
      url: text(raw.url),
      date: isoDay(raw.publishedAt),
      hazard: text(raw.hazard) || undefined,
      remedy: text(raw.remedy) || undefined,
      products: [{ name: title, model: model || undefined }],
    });
  }
  const agencies = feed.agencies.filter((agency): agency is RecallSource => typeof agency === 'string' && SOURCE_IDS.has(agency));
  return { recalls, agencies };
}

export interface FeedResult {
  recalls: Recall[];
  /** Sources that answered. A source missing here was unreachable or unreadable. */
  reached: RecallSource[];
}

/** Fetches the worldwide feed's JSON (the `recall-feed` Edge Function) or resolves null. Never rejects. */
export type GlobalFeedSource = () => Promise<unknown>;

async function getText(url: string, fetchImpl: FetchLike): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetchImpl(url, { signal: controller.signal, headers: { Accept: 'application/json, application/xml, text/xml' } });
    return response.ok ? await response.text() : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** ISO date `years` years before `today`, clamped to the 28th so leap days cannot produce an invalid date. */
export function yearsBack(today: string, years: number): string {
  const [year = '2000', month = '01', day = '01'] = today.split('-');
  return `${Number(year) - years}-${month}-${String(Math.min(Number(day), 28)).padStart(2, '0')}`;
}

async function readDirect(source: RecallSource, today: string, fetchImpl: FetchLike): Promise<Recall[] | null> {
  const url =
    source === 'cpsc' ? `${CPSC_URL}?format=json&RecallDateStart=${yearsBack(today, 2)}` : source === 'accc' ? ACCC_URL : OPSS_URL;
  const body = await getText(url, fetchImpl);
  if (body === null) return null;
  try {
    if (source === 'cpsc') return parseCpsc(JSON.parse(body));
    if (source === 'opss') return parseOpss(JSON.parse(body));
    return /<item[\s>]/i.test(body) ? parseAcccRss(body) : null;
  } catch {
    // Unreadable body: treat the source as unreachable.
    return null;
  }
}

/**
 * Collects public notices. The worldwide feed (every agency, already cleaned up) is asked first when one is given;
 * agencies it did not carry are then read straight from their own public lists (`DIRECT_SOURCES`). Each failure
 * only removes that source from `reached`; this never throws, so the screen can always fall back to the saved list.
 */
export async function fetchRecalls(
  today: string,
  fetchImpl: FetchLike = fetch as unknown as FetchLike,
  globalFeed?: GlobalFeedSource
): Promise<FeedResult> {
  const recalls: Recall[] = [];
  const reached: RecallSource[] = [];

  if (globalFeed) {
    const feed = parseGlobalFeed(await globalFeed().catch(() => null));
    if (feed) {
      recalls.push(...feed.recalls);
      reached.push(...feed.agencies);
    }
  }

  const direct = DIRECT_SOURCES.filter((source) => !reached.includes(source));
  const answers = await Promise.all(direct.map((source) => readDirect(source, today, fetchImpl)));
  direct.forEach((source, index) => {
    const list = answers[index];
    if (!list) return;
    recalls.push(...list);
    reached.push(source);
  });
  return { recalls, reached };
}
