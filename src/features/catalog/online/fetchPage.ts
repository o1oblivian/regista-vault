const TIMEOUT_MS = 8_000;
const MAX_CHARS = 400_000;
const READABLE = /text\/html|text\/plain|application\/json|application\/ld\+json/i;

type FetchLike = (url: string, init?: { signal?: AbortSignal; headers?: Record<string, string> }) => Promise<{
  ok: boolean;
  headers: { get(name: string): string | null };
  text: () => Promise<string>;
}>;

/**
 * Fetches one http(s) page on this device. A failure, a timeout, or a file that is not text
 * comes back as null so the form can still open with whatever the code itself contained.
 */
export async function fetchPageText(url: string, fetchImpl: FetchLike = fetch as unknown as FetchLike): Promise<string | null> {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetchImpl(parsed.toString(), {
      signal: controller.signal,
      headers: { Accept: 'text/html,application/json;q=0.9,text/plain;q=0.8' },
    });
    if (!response.ok) return null;
    const type = response.headers.get('content-type') ?? '';
    if (type !== '' && !READABLE.test(type)) return null;
    return (await response.text()).slice(0, MAX_CHARS);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
