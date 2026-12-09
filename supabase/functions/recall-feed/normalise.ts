// Pure helpers for the recall-feed Edge Function: every agency's notice list is reduced to one shape.
// No network and no Deno APIs in this file, so `npm test` can run it in plain Node.

export type Agency = 'oecd' | 'safetygate' | 'cpsc' | 'accc' | 'opss' | 'healthcanada' | 'nz';

export const AGENCIES: readonly Agency[] = ['oecd', 'safetygate', 'cpsc', 'accc', 'opss', 'healthcanada', 'nz'];

/** One public recall notice in the shape the app reads. Empty strings mean the agency did not say. */
export interface UnifiedRecall {
  /** Unique across agencies, for example `cpsc:24-123`. */
  id: string;
  agency: Agency;
  /** ISO 3166 alpha-2 of the agency's country, `EU` for Safety Gate. */
  country: string;
  title: string;
  brand: string;
  model: string;
  hazard: string;
  remedy: string;
  /** ISO YYYY-MM-DD, or empty when the agency gave no readable date. */
  publishedAt: string;
  url: string;
}

const FIELD_LIMIT = 240;

function text(value: unknown): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
}

function clip(value: string, limit = FIELD_LIMIT): string {
  return value.length > limit ? `${value.slice(0, limit - 1)}…` : value;
}

/** ISO day from an ISO stamp, an RFC 822 date or a day-first `DD-MM-YYYY` date. Empty when unreadable. */
export function isoDay(value: unknown): string {
  if (typeof value !== 'string') return '';
  const iso = /^(\d{4}-\d{2}-\d{2})/.exec(value.trim());
  if (iso) return iso[1] ?? '';
  const dayFirst = /^(\d{2})[-/](\d{2})[-/](\d{4})$/.exec(value.trim());
  if (dayFirst) return `${dayFirst[3]}-${dayFirst[2]}-${dayFirst[1]}`;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? '' : parsed.toISOString().slice(0, 10);
}

/** ISO date `years` years before `today`, clamped to the 28th so leap days cannot produce an invalid date. */
export function yearsBack(today: string, years: number): string {
  const [year = '2000', month = '01', day = '01'] = today.split('-');
  return `${Number(year) - years}-${month}-${String(Math.min(Number(day), 28)).padStart(2, '0')}`;
}

function decodeEntities(value: string): string {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ');
}

/** Unwraps CDATA, drops markup and decodes entities. */
function plainXml(value: string): string {
  return decodeEntities(value.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

function xmlField(block: string, name: string): string {
  const found = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i').exec(block);
  return found?.[1] ? plainXml(found[1]) : '';
}

function make(partial: Partial<UnifiedRecall> & Pick<UnifiedRecall, 'id' | 'agency' | 'country' | 'title'>): UnifiedRecall {
  return {
    brand: '',
    model: '',
    hazard: '',
    remedy: '',
    publishedAt: '',
    url: '',
    ...partial,
    title: clip(partial.title, 200),
    hazard: clip(partial.hazard ?? ''),
    remedy: clip(partial.remedy ?? ''),
  };
}

function firstName(list: unknown): string {
  if (!Array.isArray(list)) return '';
  for (const entry of list) {
    const name = text((entry as { Name?: unknown } | null)?.Name);
    if (name !== '') return name;
  }
  return '';
}

/** US CPSC recall JSON (saferproducts.gov). Malformed entries are skipped. */
export function parseCpsc(json: unknown): UnifiedRecall[] {
  if (!Array.isArray(json)) return [];
  const out: UnifiedRecall[] = [];
  for (const raw of json) {
    const entry = (raw ?? {}) as Record<string, unknown>;
    const number = text(entry.RecallNumber) || text(entry.RecallID);
    const title = text(entry.Title);
    if (number === '' || title === '') continue;
    const products = Array.isArray(entry.Products) ? (entry.Products as Record<string, unknown>[]) : [];
    out.push(
      make({
        id: `cpsc:${number}`,
        agency: 'cpsc',
        country: 'US',
        title,
        brand: firstName(entry.Manufacturers),
        model: text(products.find((product) => text(product?.Model) !== '')?.Model),
        hazard: firstName(entry.Hazards),
        remedy: firstName(entry.Remedies),
        publishedAt: isoDay(entry.RecallDate),
        url: text(entry.URL),
      })
    );
  }
  return out;
}

/** Australian ACCC Product Safety RSS. The title is the product name; the feed's description carries markup only, so no hazard is read. */
export function parseAccc(xml: string): UnifiedRecall[] {
  const out: UnifiedRecall[] = [];
  for (const block of xml.match(/<item[\s>][\s\S]*?<\/item>/gi) ?? []) {
    const title = xmlField(block, 'title');
    if (title === '') continue;
    const link = xmlField(block, 'link');
    out.push(
      make({
        id: `accc:${xmlField(block, 'guid') || link || title}`,
        agency: 'accc',
        country: 'AU',
        title,
        publishedAt: isoDay(xmlField(block, 'pubDate')),
        url: link,
      })
    );
  }
  return out;
}

/** UK OPSS notices from the GOV.UK search API (document type product_safety_alert_report_recall). */
export function parseOpss(json: unknown): UnifiedRecall[] {
  const results = (json as { results?: unknown } | null)?.results;
  if (!Array.isArray(results)) return [];
  const out: UnifiedRecall[] = [];
  for (const raw of results) {
    const entry = (raw ?? {}) as Record<string, unknown>;
    const link = text(entry.link);
    const title = text(entry.title);
    if (link === '' || title === '') continue;
    out.push(
      make({
        id: `opss:${link}`,
        agency: 'opss',
        country: 'GB',
        title,
        hazard: text(entry.description),
        publishedAt: isoDay(entry.public_timestamp),
        url: link.startsWith('http') ? link : `https://www.gov.uk${link}`,
      })
    );
  }
  return out;
}

/**
 * Health Canada's open recall data. Only consumer-product notices are kept (food, drugs and devices never concern
 * the items in a home inventory), and only those updated on or after `since`.
 */
export function parseHealthCanada(json: unknown, since: string): UnifiedRecall[] {
  if (!Array.isArray(json)) return [];
  const out: UnifiedRecall[] = [];
  for (const raw of json) {
    const entry = (raw ?? {}) as Record<string, unknown>;
    if (text(entry.Organization) !== 'Consumer product safety') continue;
    const id = text(entry.NID);
    const title = text(entry.Title);
    const day = isoDay(entry['Last updated']);
    if (id === '' || title === '' || day < since) continue;
    out.push(
      make({
        id: `healthcanada:${id}`,
        agency: 'healthcanada',
        country: 'CA',
        title,
        hazard: text(entry.Issue),
        publishedAt: day,
        url: text(entry.URL),
      })
    );
  }
  return out;
}

const NZ_ORIGIN = 'https://www.productsafety.govt.nz';

/** New Zealand Product Safety "Recalled products" page. Reads each article's link, date and title. */
export function parseNz(html: string): UnifiedRecall[] {
  const out: UnifiedRecall[] = [];
  for (const block of html.match(/<article class="recall"[\s\S]*?<\/article>/gi) ?? []) {
    const href = /<a href="(\/recalls\/[^"]+)"/i.exec(block)?.[1];
    const title = /<h1 class="recall__title">([\s\S]*?)<\/h1>/i.exec(block)?.[1];
    if (!href || !title) continue;
    out.push(
      make({
        id: `nz:${href.replace('/recalls/', '')}`,
        agency: 'nz',
        country: 'NZ',
        title: plainXml(title),
        publishedAt: isoDay(/<time datetime="([^"]+)"/i.exec(block)?.[1]),
        url: `${NZ_ORIGIN}${href}`,
      })
    );
  }
  return out;
}

/**
 * The detail URLs of the newest weekly reports in the Safety Gate list, newest first. The list is not in date
 * order, so this sorts by year and week.
 */
export function parseSafetyGateList(xml: string, limit: number): string[] {
  const reports: { year: number; week: number; url: string }[] = [];
  for (const block of xml.match(/<weeklyReport>[\s\S]*?<\/weeklyReport>/gi) ?? []) {
    const url = decodeEntities(xmlField(block, 'URL')).replace(/,+$/, '').trim();
    const year = Number(xmlField(block, 'year'));
    const week = Number(xmlField(block, 'week'));
    if (url.startsWith('https://') && Number.isFinite(year) && Number.isFinite(week)) reports.push({ year, week, url });
  }
  return reports
    .sort((a, b) => b.year - a.year || b.week - a.week)
    .slice(0, limit)
    .map((report) => report.url);
}

function measureOf(measures: string): string {
  const found = /Category of measure\(s\):\s*(.*?)(?:Date of entry into force|Type of economic operator|$)/i.exec(measures);
  return text(found?.[1]);
}

/** One EU Safety Gate weekly report (XML). Each `<notifications>` block is one alert. */
export function parseSafetyGateReport(xml: string): UnifiedRecall[] {
  const out: UnifiedRecall[] = [];
  for (const block of xml.match(/<notifications[\s>][\s\S]*?<\/notifications>/gi) ?? []) {
    const caseNumber = xmlField(block, 'caseNumber');
    const brand = xmlField(block, 'brand');
    const name = xmlField(block, 'name');
    const product = xmlField(block, 'product');
    if (caseNumber === '' || (brand === '' && name === '' && product === '')) continue;
    let title = [brand, name].filter((part) => part !== '').join(' ') || product;
    if (product !== '' && !title.toLowerCase().includes(product.toLowerCase())) title = `${title} (${product})`;
    out.push(
      make({
        id: `safetygate:${caseNumber}`,
        agency: 'safetygate',
        country: 'EU',
        title,
        brand,
        model: xmlField(block, 'type_numberOfModel'),
        hazard: xmlField(block, 'danger') || xmlField(block, 'riskType'),
        remedy: measureOf(xmlField(block, 'measures')),
        publishedAt: isoDay(xmlField(block, 'publicationDate')),
        url: xmlField(block, 'reference') || 'https://ec.europa.eu/safety-gate-alerts/',
      })
    );
  }
  return out;
}

const OECD_HAZARDS = new Set([
  'fire',
  'burn',
  'choking',
  'injury',
  'electric shock',
  'laceration',
  'explosion',
  'fall',
  'strangulation',
  'suffocation',
  'poisoning',
  'overheating',
  'electrocution',
]);

/**
 * OECD GlobalRecalls search results. The portal lists each notice once per language, so only English rows are read.
 * Countries in `skip` are left out because a direct agency feed already covers them.
 */
export function parseOecd(json: unknown, skip: ReadonlySet<string> = new Set()): UnifiedRecall[] {
  const results = (json as { results?: unknown } | null)?.results;
  if (!Array.isArray(results)) return [];
  const out: UnifiedRecall[] = [];
  for (const raw of results) {
    const entry = (raw ?? {}) as Record<string, unknown>;
    const country = text(entry.countryId);
    const id = text(entry.id);
    const title = text(entry['product.name']);
    if (text(entry.languageId) !== 'EN' || country === '' || id === '' || title === '' || skip.has(country)) continue;
    const tags = Array.isArray(entry.tags) ? (entry.tags as { value?: unknown }[]) : [];
    const hazards = tags.map((tag) => text(tag?.value).toLowerCase()).filter((word) => OECD_HAZARDS.has(word));
    out.push(
      make({
        id: `oecd:${country}:${id}`,
        agency: 'oecd',
        country,
        title,
        hazard: [...new Set(hazards)].join(', '),
        publishedAt: isoDay(entry.date),
        url: text(entry.extUrl),
      })
    );
  }
  return out;
}

/** Newest first, one entry per id, at most `keep` entries. */
export function mergeRecalls(lists: readonly (readonly UnifiedRecall[])[], keep: number): UnifiedRecall[] {
  const byId = new Map<string, UnifiedRecall>();
  for (const list of lists) for (const recall of list) if (!byId.has(recall.id)) byId.set(recall.id, recall);
  return [...byId.values()].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)).slice(0, keep);
}

/**
 * Fresh notices for the agencies that answered, plus the previously stored notices of the agencies that did not,
 * so one agency's outage never erases its earlier data.
 */
export function combineWithPrevious(
  previous: readonly UnifiedRecall[],
  fresh: readonly UnifiedRecall[],
  reached: readonly Agency[],
  keep: number
): UnifiedRecall[] {
  return mergeRecalls([fresh, previous.filter((recall) => !reached.includes(recall.agency))], keep);
}
