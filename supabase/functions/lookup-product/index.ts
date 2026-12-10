// Live product name search for the Add screen. No API key and no built-in product or brand lists.
//
// Two retail search-suggestion feeds (Google Shopping and Amazon) say what people are shopping for right now, and
// Open Products Facts adds barcodes, photos and brands. Suggestions that are about price, reviews, comparisons,
// log-ins, support or accessories are dropped, and each product gets a category and its usual warranty from the
// product type named in its title or, for a bare model name, in the longer suggestions for that name. A photo is
// attached only when it is of the product (Open Products Facts, or a Wikipedia page about that very product);
// otherwise there is none. GEMINI_API_KEY is not read and is not required.
//
// Two requests:
//   { "query": "denon perl" }          -> { "products": [...] }
//   { "photoOf": "Denon PerL Pro" }    -> { "photo": "https://..." | null }
// The second looks for a photo of that one product in Wikipedia, Wikimedia Commons and DuckDuckGo image results,
// keeps only results whose title is about the product, and returns one only after fetching it and checking that it
// loads and is a real picture of a sensible size. The app shows a labelled stand-in when this answers null.
//
// The app calls this first and searches the same endpoints itself when this is unreachable or has nothing: a phone's
// connection is often let through where a data centre's is not.
//
// Deploy: supabase functions deploy lookup-product

import { CatalogSearchError, findProductPhoto, searchProductCatalog } from '../../../src/services/productCatalogSearch.ts';
import { clientKey, createRateLimiter, declaresTooLarge } from '../_shared/rateLimit.ts';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, apikey, x-client-info, content-type',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const requestLimiter = createRateLimiter({ limit: 60, windowMs: 60_000 });
const MAX_BODY_BYTES = 2048;
const MAX_TITLE_CHARS = 120;

const limited = (retryAfterSeconds: number) =>
  new Response(JSON.stringify({ error: 'rate_limited' }), {
    status: 429,
    headers: { ...cors, 'Content-Type': 'application/json', 'Retry-After': String(retryAfterSeconds) },
  });

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (request.method !== 'POST') return json({ error: 'Use POST.' }, 405);

  const allowance = requestLimiter.check(clientKey(request.headers));
  if (!allowance.allowed) return limited(allowance.retryAfterSeconds);
  if (declaresTooLarge(request.headers, MAX_BODY_BYTES)) return json({ error: 'Request too large.' }, 413);

  let body: { query?: unknown; photoOf?: unknown };
  try {
    const text = await request.text();
    if (text.length > MAX_BODY_BYTES) return json({ error: 'Request too large.' }, 413);
    body = JSON.parse(text) as typeof body;
  } catch {
    return json({ error: 'Send JSON.' }, 400);
  }

  if (typeof body?.photoOf === 'string') {
    const title = body.photoOf.replace(/\s+/g, ' ').trim();
    if (title.length < 3 || title.length > MAX_TITLE_CHARS) return json({ error: 'Send a product name of 3 to 120 characters.' }, 400);
    // Every failure is "no photo": the app then shows its stand-in or looks for one itself.
    return json({ photo: (await findProductPhoto(title)) ?? null });
  }

  const query = typeof body?.query === 'string' ? body.query.replace(/\s+/g, ' ').trim() : '';
  if (query.length < 3) return json({ error: 'Send at least 3 characters.' }, 400);

  try {
    return json({ products: await searchProductCatalog(query) });
  } catch (error) {
    // Every source was unreachable from here. A non-200 answer sends the app to the live endpoints itself.
    if (error instanceof CatalogSearchError && error.reason === 'offline') return json({ error: 'unavailable' }, 502);
    return json({ products: [] });
  }
});
