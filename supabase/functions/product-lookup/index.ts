// Product lookup for the Add screen: type a name or scan a barcode, get real products back.
//
// Why this is a function and not a call from the phone:
//  - Providers allow very few free requests (UPCitemdb's trial: about 100 a day per IP). Every answer is kept in
//    the product_cache table, so a product anyone has looked up once is instant and costs nothing the next time.
//  - Provider keys stay here. Nothing in the app bundle can be used to run up a bill.
//  - Providers can be swapped or added without shipping a new app.
//
// Providers today: UPCitemdb (names and barcodes; set UPCITEMDB_USER_KEY for the paid plan's higher limits) and
// Open Food Facts (barcodes of packaged food). Add another by writing a function that returns Product[] and
// putting it in the lists below.
//
// Deploy:  supabase functions deploy product-lookup
// Optional: supabase secrets set UPCITEMDB_USER_KEY=...
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided to functions automatically.

import { createClient } from 'npm:@supabase/supabase-js@2';

import {
  cacheKey,
  isBarcode,
  mergeProducts,
  normaliseQuery,
  parseOpenFoodFacts,
  parseUpcItems,
  type Product,
} from './normalise.ts';

const HIT_DAYS = 30;
/** A miss is kept briefly, so a typo typed twice does not spend two lookups, but a new listing is found soon. */
const MISS_HOURS = 24;
const PROVIDER_TIMEOUT_MS = 8000;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

class RateLimited extends Error {}

async function getJson(url: string, headers: Record<string, string> = {}): Promise<unknown> {
  const response = await fetch(url, {
    headers: { Accept: 'application/json', ...headers },
    signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
  });
  if (response.status === 429) throw new RateLimited('Provider limit reached.');
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Provider answered ${response.status}.`);

  const body = await response.json();
  if ((body as { code?: unknown } | null)?.code === 'EXCEED_LIMIT') throw new RateLimited('Provider limit reached.');
  return body;
}

function upcHeaders(): Record<string, string> {
  const key = Deno.env.get('UPCITEMDB_USER_KEY');
  return key ? { user_key: key, key_type: '3scale' } : {};
}

function upcBase(): string {
  return Deno.env.get('UPCITEMDB_USER_KEY')
    ? 'https://api.upcitemdb.com/prod/v1'
    : 'https://api.upcitemdb.com/prod/trial';
}

const searchUpc = async (query: string): Promise<Product[]> =>
  parseUpcItems(
    await getJson(`${upcBase()}/search?s=${encodeURIComponent(query)}&match_mode=0&type=product&offset=0`, upcHeaders())
  );

const lookupUpc = async (barcode: string): Promise<Product[]> =>
  parseUpcItems(await getJson(`${upcBase()}/lookup?upc=${encodeURIComponent(barcode)}`, upcHeaders()));

const lookupOpenFoodFacts = async (barcode: string): Promise<Product[]> =>
  parseOpenFoodFacts(
    await getJson(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(barcode)}.json`)
  );

/**
 * Runs every provider and keeps what answered. Only when nothing answered at all is that an error, and a
 * rate limit is reported as one so the app can say so.
 */
async function ask(providers: readonly Promise<Product[]>[]): Promise<Product[]> {
  const settled = await Promise.allSettled(providers);
  const answered = settled.filter((result): result is PromiseFulfilledResult<Product[]> => result.status === 'fulfilled');

  if (answered.length === 0) {
    const limited = settled.some((result) => result.status === 'rejected' && result.reason instanceof RateLimited);
    throw limited ? new RateLimited('Daily lookup limit reached.') : new Error('Every provider failed.');
  }
  return mergeProducts(answered.map((result) => result.value));
}

Deno.serve(async (request) => {
  if (request.method !== 'POST') return json({ error: 'Use POST.' }, 405);

  let body: { query?: unknown; barcode?: unknown };
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Send JSON.' }, 400);
  }

  const barcode = typeof body.barcode === 'string' && isBarcode(body.barcode) ? body.barcode.trim() : null;
  const query = typeof body.query === 'string' ? normaliseQuery(body.query) : '';
  if (barcode === null && query.length < 3) return json({ error: 'Send a barcode or at least 3 characters.' }, 400);

  const kind = barcode !== null ? 'barcode' : 'search';
  const key = cacheKey(kind, barcode ?? query);
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

  const { data: cached } = await admin.from('product_cache').select('payload, expires_at').eq('key', key).maybeSingle();
  const cachedProducts = (cached?.payload as Product[] | undefined) ?? null;
  if (cachedProducts && new Date(cached!.expires_at).getTime() > Date.now()) {
    return json({ products: cachedProducts, cached: true });
  }

  try {
    const products = await ask(
      barcode !== null ? [lookupUpc(barcode), lookupOpenFoodFacts(barcode)] : [searchUpc(query)]
    );
    const expiresAt = new Date(Date.now() + (products.length > 0 ? HIT_DAYS * 24 : MISS_HOURS) * 3_600_000);
    await admin
      .from('product_cache')
      .upsert({ key, kind, payload: products, expires_at: expiresAt.toISOString(), updated_at: new Date().toISOString() });
    return json({ products, cached: false });
  } catch (error) {
    // An out-of-date answer beats no answer when the providers are down or out of quota.
    if (cachedProducts) return json({ products: cachedProducts, cached: true, stale: true });
    return error instanceof RateLimited ? json({ error: 'rate_limited' }, 429) : json({ error: 'unavailable' }, 502);
  }
});
