// Product lookup for the Add screen: type a name or scan a barcode, get real products back.
//
// Why this is a function and not a call from the phone:
//  - Providers allow very few free requests (UPCitemdb's trial: about 100 a day per IP). Every answer is kept in
//    the product_cache table, so a product anyone has looked up once is instant and costs nothing the next time.
//  - Provider keys stay here. Nothing in the app bundle can be used to run up a bill.
//  - Providers can be swapped or added without shipping a new app.
//
// Providers today: UPCitemdb for barcodes, plus Open Food Facts, Open Beauty Facts and Open Products Facts.
// A typed name also asks the live search-suggestion feeds and Open Products Facts. None of those need a key.
// Set UPCITEMDB_USER_KEY for the paid plan's higher limits.
// Add another by writing a function that returns Product[] and putting it in the lists below.
//
// Deploy:  supabase functions deploy product-lookup
// Needs:   supabase/migrations/0024_upc_daily_cap.sql, or UPCitemdb is skipped and only the free catalogs answer.
// Optional: supabase secrets set UPCITEMDB_USER_KEY=...   (add UPCITEMDB_PLAN=pro on the PRO plan)
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided to functions automatically.

import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

import { CatalogSearchError, searchProductCatalog } from '../../../src/services/productCatalogSearch.ts';
import { clientKey, createRateLimiter, declaresTooLarge } from '../_shared/rateLimit.ts';

import {
  cacheKey,
  isBarcode,
  mergeProducts,
  normaliseQuery,
  parseOpenFacts,
  parseUpcItems,
  type Product,
} from './normalise.ts';
import { upcQuota, type UpcRequestKind } from './upcQuota.ts';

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

/**
 * Takes one request from the daily UPCitemdb allowance shared by every caller. When the count cannot be read,
 * UPCitemdb is skipped rather than called uncounted; the free catalogs still answer.
 */
async function takeUpcRequest(admin: SupabaseClient, kind: UpcRequestKind): Promise<void> {
  const quota = upcQuota(kind, Boolean(Deno.env.get('UPCITEMDB_USER_KEY')), Deno.env.get('UPCITEMDB_PLAN'));
  const { data: allowed, error } = await admin.rpc('take_upc_request', {
    p_kind: kind,
    p_kind_limit: quota.kindLimit,
    p_total_limit: quota.totalLimit,
  });
  if (error) {
    console.error('take_upc_request failed', error);
    throw new Error('The UPCitemdb allowance could not be checked.');
  }
  if (allowed !== true) throw new RateLimited('Daily lookup limit reached.');
}

const searchUpc = async (admin: SupabaseClient, query: string): Promise<Product[]> => {
  await takeUpcRequest(admin, 'search');
  return parseUpcItems(
    await getJson(`${upcBase()}/search?s=${encodeURIComponent(query)}&match_mode=0&type=product&offset=0`, upcHeaders())
  );
};

/** Free name search. A busy barcode catalog must not erase a television these sources already found. */
const searchCatalog = async (query: string): Promise<Product[]> => {
  try {
    const found = await searchProductCatalog(query);
    return found.map((item) => ({
      id: item.id,
      title: item.title,
      brand: item.brand,
      model: item.model,
      categoryPath: item.categoryPath,
      ...(item.imageUrl ? { imageUrl: item.imageUrl } : {}),
      ...(item.description ? { description: item.description } : {}),
      ...(item.category ? { category: item.category } : {}),
      ...(item.warrantyMonths != null ? { warrantyMonths: item.warrantyMonths } : {}),
    }));
  } catch (error) {
    if (error instanceof CatalogSearchError) return [];
    throw error;
  }
};

const lookupUpc = async (admin: SupabaseClient, barcode: string): Promise<Product[]> => {
  await takeUpcRequest(admin, 'lookup');
  return parseUpcItems(await getJson(`${upcBase()}/lookup?upc=${encodeURIComponent(barcode)}`, upcHeaders()));
};

const FACT_HOSTS = [
  'https://world.openfoodfacts.org',
  'https://world.openbeautyfacts.org',
  'https://world.openproductsfacts.org',
];
const FACT_FIELDS = 'code,product_name,product_name_en,generic_name,brands,categories,image_url,image_front_url,selected_images,ingredients_text';

const lookupOpenFacts = async (barcode: string): Promise<Product[]> => {
  const found: Product[] = [];
  for (const host of FACT_HOSTS) {
    try {
      const body = await getJson(
        `${host}/api/v2/product/${encodeURIComponent(barcode)}.json?fields=${FACT_FIELDS}`,
        { 'User-Agent': 'Regista/1.0 (barcode lookup)' }
      );
      const product = parseOpenFacts(body);
      if (!product) continue;
      found.push(product);
      if (product.imageUrl) break;
    } catch {
      // This catalog missed. The next one, or UPCitemdb, can still answer.
    }
  }
  return found;
};

/**
 * Runs every provider and keeps what answered. A rate limit or a total outage is an error so a miss is
 * not cached over a live catalog. A real empty answer is returned as an empty list.
 */
async function ask(providers: readonly Promise<Product[]>[]): Promise<Product[]> {
  const settled = await Promise.allSettled(providers);
  const answered = settled.filter((result): result is PromiseFulfilledResult<Product[]> => result.status === 'fulfilled');
  const products = mergeProducts(answered.map((result) => result.value));
  if (products.length > 0) return products;
  const rejected = settled.some((result) => result.status === 'rejected');
  if (rejected || answered.length === 0) {
    const limited = settled.some((result) => result.status === 'rejected' && result.reason instanceof RateLimited);
    throw limited ? new RateLimited('Daily lookup limit reached.') : new Error('Every provider failed.');
  }
  return products;
}

/** Every request counts here. Answers from the cache are cheap, so the allowance is generous. */
const requestLimiter = createRateLimiter({ limit: 60, windowMs: 60_000 });
/** Only a cache miss spends provider quota, so it gets a much smaller allowance. */
const providerLimiter = createRateLimiter({ limit: 12, windowMs: 60_000 });
const MAX_BODY_BYTES = 2048;

const limited = (retryAfterSeconds: number) =>
  new Response(JSON.stringify({ error: 'rate_limited' }), {
    status: 429,
    headers: { 'Content-Type': 'application/json', 'Retry-After': String(retryAfterSeconds) },
  });

Deno.serve(async (request) => {
  if (request.method !== 'POST') return json({ error: 'Use POST.' }, 405);

  const caller = clientKey(request.headers);
  const allowance = requestLimiter.check(caller);
  if (!allowance.allowed) return limited(allowance.retryAfterSeconds);
  if (declaresTooLarge(request.headers, MAX_BODY_BYTES)) return json({ error: 'Request too large.' }, 413);

  let body: { query?: unknown; barcode?: unknown };
  try {
    const text = await request.text();
    if (text.length > MAX_BODY_BYTES) return json({ error: 'Request too large.' }, 413);
    body = JSON.parse(text) as typeof body;
  } catch {
    return json({ error: 'Send JSON.' }, 400);
  }
  if (typeof body !== 'object' || body === null) return json({ error: 'Send JSON.' }, 400);

  const barcode = typeof body.barcode === 'string' && isBarcode(body.barcode) ? body.barcode.trim() : null;
  const query = typeof body.query === 'string' ? normaliseQuery(body.query) : '';
  if (barcode === null && query.length < 3) return json({ error: 'Send a barcode or at least 3 characters.' }, 400);

  const kind = barcode !== null ? 'barcode' : 'search';
  const key = cacheKey(kind, barcode ?? query);
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

  const { data: cached } = await admin.from('product_cache').select('payload, expires_at').eq('key', key).maybeSingle();
  const cachedProducts = (cached?.payload as Product[] | undefined) ?? null;
  const fresh = Boolean(cachedProducts && new Date(cached!.expires_at).getTime() > Date.now());
  const thinBarcode = Boolean(
    barcode !== null && fresh && cachedProducts && cachedProducts.length > 0 && cachedProducts.every((item) => !item.imageUrl)
  );
  if (fresh && !thinBarcode) {
    return json({ products: cachedProducts, cached: true });
  }

  const providerAllowance = providerLimiter.check(caller);
  if (!providerAllowance.allowed) {
    // Out of lookups for now. An older answer beats none; otherwise the app shows its own "try again" message.
    if (cachedProducts) return json({ products: cachedProducts, cached: true, stale: true });
    return limited(providerAllowance.retryAfterSeconds);
  }

  try {
    const products = await ask(
      barcode !== null ? [lookupUpc(admin, barcode), lookupOpenFacts(barcode)] : [searchUpc(admin, query), searchCatalog(query)]
    );
    if (products.length === 0 && cachedProducts && cachedProducts.length > 0) {
      return json({ products: cachedProducts, cached: true, stale: true });
    }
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
