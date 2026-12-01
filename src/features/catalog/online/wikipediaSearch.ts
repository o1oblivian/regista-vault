import { OnlineSearchError, type OnlineProduct } from './upcItemDb';

/**
 * Wikipedia as a second place to look. The barcode database only knows things sold with a barcode, so a car, a
 * watch model or a piece of furniture finds nothing there. Wikipedia has no key and no daily cap, spots typos
 * ("porche" becomes "porsche"), and gives a short description and a photo. It is a way to name a product and
 * fetch a picture, never a source of warranty terms.
 */

const ENDPOINT = 'https://en.wikipedia.org/w/api.php';
const REQUEST_TIMEOUT_MS = 8_000;
const MAX_RESULTS = 6;

/** Pages that are not products: lists, disambiguation pages, people, shows, music. */
const NOT_A_PRODUCT =
  /disambiguation|topics referred to|\b(actor|actress|singer|politician|footballer|musician|rapper|writer|film|television|tv series|album|song|episode|novel|village|city|town)\b/i;

type FetchLike = (url: string, init?: { signal?: AbortSignal; headers?: Record<string, string> }) => Promise<{
  ok: boolean;
  status: number;
  json: () => Promise<unknown>;
}>;

interface WikiPage {
  pageid?: number;
  title?: string;
  description?: string;
  index?: number;
  thumbnail?: { source?: string };
}

export function buildWikipediaUrl(query: string): string {
  const params = [
    'action=query',
    'generator=search',
    `gsrsearch=${encodeURIComponent(query.trim())}`,
    `gsrlimit=${MAX_RESULTS + 4}`,
    'prop=pageimages%7Cdescription',
    'piprop=thumbnail',
    'pithumbsize=640',
    'redirects=1',
    'format=json',
    'formatversion=2',
  ];
  return `${ENDPOINT}?${params.join('&')}`;
}

export function buildSuggestionUrl(query: string): string {
  return `${ENDPOINT}?action=query&list=search&srsearch=${encodeURIComponent(query.trim())}&srlimit=1&srinfo=suggestion&format=json&formatversion=2`;
}

/** A logo or a diagram is not a photo of the thing, so it is dropped rather than shown as its picture. */
function usableImage(url: string | undefined): string | undefined {
  if (!url || !/^https:\/\//i.test(url)) return undefined;
  return /logo|\.svg|flag_of|icon|map/i.test(url) ? undefined : url;
}

/** Reads the API body defensively. Pages that are clearly not products are dropped. */
export function parseWikipediaPages(body: unknown): OnlineProduct[] {
  const pages = (body as { query?: { pages?: unknown } } | null)?.query?.pages;
  if (!Array.isArray(pages)) return [];

  return (pages as WikiPage[])
    .filter((page) => typeof page.title === 'string' && page.title !== '' && typeof page.pageid === 'number')
    .filter((page) => !/^list of /i.test(page.title ?? '') && !NOT_A_PRODUCT.test(page.description ?? ''))
    .filter((page) => (page.description ?? '') !== '')
    .sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
    .slice(0, MAX_RESULTS)
    .map((page) => ({
      id: `wiki:${page.pageid}`,
      title: page.title as string,
      brand: '',
      model: '',
      categoryPath: page.description ?? '',
      imageUrl: usableImage(page.thumbnail?.source),
    }));
}

async function getJson(url: string, fetchImpl: FetchLike, timeoutMs: number): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    let response;
    try {
      response = await fetchImpl(url, {
        signal: controller.signal,
        headers: { Accept: 'application/json', 'Api-User-Agent': 'Regista/1.0 (asset and warranty passport app)' },
      });
    } catch (error) {
      if (controller.signal.aborted || (error as { name?: string } | null)?.name === 'AbortError') {
        throw new OnlineSearchError('timeout', 'The search timed out.');
      }
      throw new OnlineSearchError('offline', 'The search could not be reached.');
    }
    if (response.status === 429) throw new OnlineSearchError('rate_limited', 'Too many searches.');
    if (!response.ok) throw new OnlineSearchError('unavailable', `Search answered ${response.status}.`);
    try {
      return await response.json();
    } catch {
      throw new OnlineSearchError('unavailable', 'The search answered with something unreadable.');
    }
  } finally {
    clearTimeout(timer);
  }
}

/** Drops a trailing one or two letter word, such as the "s" in "macan s", which usually spoils the match. */
function withoutTrailingFragment(query: string): string | null {
  const words = query.trim().split(/\s+/);
  if (words.length < 2) return null;
  const last = words[words.length - 1] ?? '';
  return last.length <= 2 ? words.slice(0, -1).join(' ') : null;
}

/**
 * Searches Wikipedia for `query`. When nothing comes back it tries Wikipedia's own spelling suggestion, then
 * the query without a trailing fragment, so "porche macan s" still finds the Porsche Macan.
 */
export async function searchWikipedia(
  query: string,
  fetchImpl: FetchLike = fetch as unknown as FetchLike,
  timeoutMs: number = REQUEST_TIMEOUT_MS
): Promise<OnlineProduct[]> {
  const tried = new Set<string>();
  const attempt = async (text: string) => {
    tried.add(text.toLowerCase());
    return parseWikipediaPages(await getJson(buildWikipediaUrl(text), fetchImpl, timeoutMs));
  };

  const first = await attempt(query);
  if (first.length > 0) return first;

  const suggestionBody = (await getJson(buildSuggestionUrl(query), fetchImpl, timeoutMs)) as {
    query?: { searchinfo?: { suggestion?: unknown } };
  } | null;
  const suggestion = suggestionBody?.query?.searchinfo?.suggestion;
  if (typeof suggestion === 'string' && suggestion !== '' && !tried.has(suggestion.toLowerCase())) {
    const found = await attempt(suggestion);
    if (found.length > 0) return found;
  }

  const shorter = withoutTrailingFragment(query);
  if (shorter && !tried.has(shorter.toLowerCase())) return attempt(shorter);
  return [];
}
