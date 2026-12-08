import { trimSummary, type Recall } from './recalls';

const TIMEOUT_MS = 10_000;

/** Where each feed lives. The ACCC feed refuses some networks, which is why a failure there is never fatal. */
export const CPSC_URL = 'https://www.saferproducts.gov/RestWebServices/Recall';
export const ACCC_URL = 'https://www.productsafety.gov.au/rss/recalls.xml';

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
      title,
      summary: trimSummary(tag(block, 'description')),
      url: link,
      date: isoDay(tag(block, 'pubDate')),
      products: [{ name: title }],
    });
  }
  return out;
}

export interface FeedResult {
  recalls: Recall[];
  /** Sources that answered. A source missing here was unreachable or unreadable. */
  reached: ('cpsc' | 'accc')[];
}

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

/**
 * Asks both feeds at once. Each failure only removes that source from `reached`; this never throws, so the
 * screen can always fall back to the saved list.
 */
export async function fetchRecalls(today: string, fetchImpl: FetchLike = fetch as unknown as FetchLike): Promise<FeedResult> {
  const cpscUrl = `${CPSC_URL}?format=json&RecallDateStart=${yearsBack(today, 2)}`;
  const [cpscBody, acccBody] = await Promise.all([getText(cpscUrl, fetchImpl), getText(ACCC_URL, fetchImpl)]);
  const recalls: Recall[] = [];
  const reached: FeedResult['reached'] = [];

  if (cpscBody !== null) {
    try {
      recalls.push(...parseCpsc(JSON.parse(cpscBody)));
      reached.push('cpsc');
    } catch {
      // Unreadable body: treat the source as unreachable.
    }
  }
  if (acccBody !== null && /<item[\s>]/i.test(acccBody)) {
    recalls.push(...parseAcccRss(acccBody));
    reached.push('accc');
  }
  return { recalls, reached };
}
