// Worldwide recall feed for Recall Watch: one JSON list of public product recall notices from many agencies.
//
// Why this is a function and not a set of calls from the phone:
//  - Seven agencies, three file formats and a 16 MB Health Canada download become one small, ready-made list.
//  - The list is built once and stored in the recall_cache table, so every phone reads the same copy for a few
//    hours instead of hitting each agency.
//  - Nothing about anyone's items reaches this function. The request has no body; the phone does the matching.
//
// Agencies today:
//  oecd          OECD GlobalRecalls search (40+ countries). Countries that have their own feed below are skipped.
//  safetygate    EU Safety Gate (RAPEX) weekly reports, newest three.
//  cpsc          US Consumer Product Safety Commission.
//  accc          Australia, Product Safety Australia (ACCC).
//  opss          UK Office for Product Safety and Standards, through GOV.UK.
//  healthcanada  Health Canada consumer product recalls (open data).
//  nz            New Zealand Product Safety, from the public recalls page.
// An agency that fails keeps its previously stored notices, and the response says which agencies answered.
//
// Deploy:  supabase functions deploy recall-feed
// Table:   run supabase/migrations/0011_recall_cache.sql once. Without it the function still answers, it just
//          fetches every agency on every request.
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided to functions automatically.

import { createClient } from 'npm:@supabase/supabase-js@2';

import { clientKey, createRateLimiter } from '../_shared/rateLimit.ts';

import {
  AGENCIES,
  combineWithPrevious,
  parseAccc,
  parseCpsc,
  parseHealthCanada,
  parseNz,
  parseOecd,
  parseOpss,
  parseSafetyGateList,
  parseSafetyGateReport,
  yearsBack,
  type Agency,
  type UnifiedRecall,
} from './normalise.ts';

const CACHE_KEY = 'global';
/** A stored list this young is returned as is. */
const FRESH_MS = 3 * 60 * 60 * 1000;
const KEEP = 1500;
const OECD_PAGES = 15;
const OECD_PAGE_SIZE = 20;
const SAFETY_GATE_REPORTS = 3;
/** Countries whose own agency feed is read directly, so OECD rows for them would only repeat it. */
const OECD_SKIP = new Set(['US', 'AU', 'GB', 'CA', 'NZ', 'EEA']);

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const HEADERS = { 'User-Agent': 'RegistaRecallWatch/1.0 (public recall notices)' };

async function getBody(url: string, timeoutMs = 15_000): Promise<string> {
  const response = await fetch(url, { headers: { Accept: '*/*', ...HEADERS }, signal: AbortSignal.timeout(timeoutMs) });
  if (!response.ok) throw new Error(`${url} answered ${response.status}.`);
  return await response.text();
}

async function getJson(url: string, timeoutMs?: number): Promise<unknown> {
  return JSON.parse(await getBody(url, timeoutMs));
}

type Fetcher = (today: string) => Promise<UnifiedRecall[]>;

const FETCHERS: Record<Agency, Fetcher> = {
  cpsc: async (today) =>
    parseCpsc(await getJson(`https://www.saferproducts.gov/RestWebServices/Recall?format=json&RecallDateStart=${yearsBack(today, 2)}`)),

  accc: async () => {
    const xml = await getBody('https://www.productsafety.gov.au/rss/recalls.xml');
    if (!/<item[\s>]/i.test(xml)) throw new Error('ACCC returned no items.');
    return parseAccc(xml);
  },

  opss: async () =>
    parseOpss(
      await getJson(
        'https://www.gov.uk/api/search.json?filter_format=product_safety_alert_report_recall&order=-public_timestamp&count=100' +
          '&fields=title&fields=description&fields=link&fields=public_timestamp'
      )
    ),

  healthcanada: async (today) =>
    parseHealthCanada(
      await getJson('https://recalls-rappels.canada.ca/sites/default/files/opendata-donneesouvertes/HCRSAMOpenData.json', 30_000),
      yearsBack(today, 2)
    ),

  nz: async () => {
    const recalls = parseNz(await getBody('https://www.productsafety.govt.nz/recalls'));
    if (recalls.length === 0) throw new Error('The New Zealand page had no recalls.');
    return recalls;
  },

  safetygate: async () => {
    const list = await getBody('https://ec.europa.eu/safety-gate-alerts/api/download/weeklyReport/list/xml/en', 20_000);
    const urls = parseSafetyGateList(list, SAFETY_GATE_REPORTS);
    if (urls.length === 0) throw new Error('Safety Gate listed no reports.');
    const reports = await Promise.allSettled(urls.map((url) => getBody(url, 25_000)));
    const bodies = reports.flatMap((report) => (report.status === 'fulfilled' ? [report.value] : []));
    if (bodies.length === 0) throw new Error('No Safety Gate report could be read.');
    return bodies.flatMap(parseSafetyGateReport);
  },

  oecd: async () => {
    const pages = await Promise.allSettled(
      Array.from({ length: OECD_PAGES }, (_, page) =>
        getJson(
          `https://globalrecalls.oecd.org/ws/search.xqy?lang=en&uiLang=en&sort=date&order=desc&start=${page * OECD_PAGE_SIZE}&end=${(page + 1) * OECD_PAGE_SIZE}`
        )
      )
    );
    const answered = pages.flatMap((page) => (page.status === 'fulfilled' ? [page.value] : []));
    if (answered.length === 0) throw new Error('OECD GlobalRecalls did not answer.');
    return answered.flatMap((page) => parseOecd(page, OECD_SKIP));
  },
};

interface StoredFeed {
  recalls: UnifiedRecall[];
  /** Agencies whose notices are in `recalls`. */
  agencies: Agency[];
  generatedAt: string;
}

function isStored(value: unknown): value is StoredFeed {
  const feed = value as Partial<StoredFeed> | null;
  return Array.isArray(feed?.recalls) && Array.isArray(feed?.agencies) && typeof feed?.generatedAt === 'string';
}

/** A phone asks a few times a day. This stops a loop from outside, and a refresh storm on the agencies. */
const requestLimiter = createRateLimiter({ limit: 30, windowMs: 60_000 });

Deno.serve(async (request) => {
  const allowance = requestLimiter.check(clientKey(request.headers));
  if (!allowance.allowed) {
    return new Response(JSON.stringify({ error: 'rate_limited' }), {
      status: 429,
      headers: { 'Content-Type': 'application/json', 'Retry-After': String(allowance.retryAfterSeconds) },
    });
  }

  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const admin = url && serviceKey ? createClient(url, serviceKey, { auth: { persistSession: false } }) : null;

  let previous: StoredFeed | null = null;
  try {
    const { data } = admin ? await admin.from('recall_cache').select('payload, updated_at').eq('key', CACHE_KEY).maybeSingle() : { data: null };
    if (data && isStored(data.payload)) {
      previous = data.payload;
      if (Date.now() - new Date(data.updated_at as string).getTime() < FRESH_MS) return json(previous);
    }
  } catch (error) {
    console.warn('recall_cache could not be read', error);
  }

  const today = new Date().toISOString().slice(0, 10);
  const settled = await Promise.allSettled(AGENCIES.map((agency) => FETCHERS[agency](today)));
  const fresh: UnifiedRecall[] = [];
  const reached: Agency[] = [];
  settled.forEach((result, index) => {
    const agency = AGENCIES[index];
    if (!agency) return;
    if (result.status === 'fulfilled') {
      fresh.push(...result.value);
      reached.push(agency);
    } else {
      console.warn(`${agency} failed`, result.reason);
    }
  });

  // Nothing answered: serve what is stored, or say so.
  if (reached.length === 0) return previous ? json(previous) : json({ error: 'No agency answered.' }, 502);

  const feed: StoredFeed = {
    recalls: combineWithPrevious(previous?.recalls ?? [], fresh, reached, KEEP),
    agencies: AGENCIES.filter((agency) => reached.includes(agency) || previous?.agencies.includes(agency)),
    generatedAt: new Date().toISOString(),
  };

  try {
    if (admin) await admin.from('recall_cache').upsert({ key: CACHE_KEY, payload: feed, updated_at: new Date().toISOString() });
  } catch (error) {
    console.warn('recall_cache could not be written', error);
  }
  return json(feed);
});
