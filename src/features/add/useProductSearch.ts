import { useEffect, useState } from 'react';

import { searchProducts } from '@/features/catalog/online/products';
import { OnlineSearchError, type OnlineProduct, type OnlineSearchFailure } from '@/features/catalog/online/upcItemDb';

/** Fewer characters than this match far too much to be worth a request. */
export const MIN_SEARCH_LENGTH = 3;
/** Wait for a pause in typing, so one word costs one request and not one per letter. */
const DEBOUNCE_MS = 300;
const MAX_CACHED_QUERIES = 60;

/** Answers kept for the session. The free service allows about a hundred searches a day, so repeats must be free. */
const cache = new Map<string, OnlineProduct[]>();

function remember(key: string, products: OnlineProduct[]) {
  cache.set(key, products);
  if (cache.size > MAX_CACHED_QUERIES) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
}

export type ProductSearch =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'done'; products: OnlineProduct[] }
  | { status: 'failed'; reason: OnlineSearchFailure };

type Settled = { query: string; result: Extract<ProductSearch, { status: 'done' | 'failed' }> };

/**
 * Live product search while the person types. It waits for a pause, remembers answers, and drops an answer
 * that arrives after the text has moved on. The status is derived from what the text is now, so a stale
 * answer can never be shown against a newer query.
 */
export function useProductSearch(query: string): ProductSearch {
  const needle = query.trim();
  const key = needle.toLowerCase();
  const [settled, setSettled] = useState<Settled | null>(null);

  useEffect(() => {
    if (needle.length < MIN_SEARCH_LENGTH || cache.has(key)) return;

    let isCurrent = true;
    const timer = setTimeout(() => {
      searchProducts(needle).then(
        (products) => {
          if (products.length) remember(key, products);
          if (isCurrent) setSettled({ query: key, result: { status: 'done', products } });
        },
        (error: unknown) => {
          const reason = error instanceof OnlineSearchError ? error.reason : 'unavailable';
          if (isCurrent) setSettled({ query: key, result: { status: 'failed', reason } });
        }
      );
    }, DEBOUNCE_MS);

    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
  }, [needle, key]);

  if (needle.length < MIN_SEARCH_LENGTH) return { status: 'idle' };
  const cached = cache.get(key);
  if (cached) return { status: 'done', products: cached };
  if (settled?.query === key) return settled.result;
  return { status: 'loading' };
}
