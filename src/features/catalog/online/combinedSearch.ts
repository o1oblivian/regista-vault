import { OnlineSearchError, type OnlineProduct } from './upcItemDb';

/** After the barcode service says "too many", leave it alone for a while and lean on the other source. */
const PAUSE_MS = 60_000;
const MAX_FROM_BARCODES = 6;
const MAX_FROM_WIKIPEDIA = 5;

export interface CombinedSearchDeps {
  barcodes: (query: string) => Promise<OnlineProduct[]>;
  wikipedia: (query: string) => Promise<OnlineProduct[]>;
  now?: () => number;
}

function failureOf(result: PromiseRejectedResult): OnlineSearchError {
  return result.reason instanceof OnlineSearchError
    ? result.reason
    : new OnlineSearchError('unavailable', 'The product lookup failed.');
}

/**
 * One search over two places at once: the barcode database (products sold with a barcode: electronics,
 * appliances) and Wikipedia (cars, watches, furniture, anything with a name). Either can fail or come back
 * empty without spoiling the other. It only gives up, with the most useful reason, when both found nothing and
 * at least one failed.
 */
export function createCombinedSearch({ barcodes, wikipedia, now = Date.now }: CombinedSearchDeps) {
  let pausedUntil = 0;

  return async function search(query: string): Promise<OnlineProduct[]> {
    const isPaused = now() < pausedUntil;
    const [fromBarcodes, fromWikipedia] = await Promise.allSettled([
      isPaused ? Promise.reject(new OnlineSearchError('rate_limited', 'Paused.')) : barcodes(query),
      wikipedia(query),
    ]);

    if (fromBarcodes.status === 'rejected' && !isPaused && failureOf(fromBarcodes).reason === 'rate_limited') {
      pausedUntil = now() + PAUSE_MS;
    }

    const seen = new Set<string>();
    const merged: OnlineProduct[] = [];
    const add = (products: OnlineProduct[], limit: number) => {
      for (const product of products.slice(0, limit)) {
        const key = product.title.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        merged.push(product);
      }
    };
    if (fromBarcodes.status === 'fulfilled') add(fromBarcodes.value, MAX_FROM_BARCODES);
    if (fromWikipedia.status === 'fulfilled') add(fromWikipedia.value, MAX_FROM_WIKIPEDIA);
    if (merged.length > 0) return merged;

    if (fromBarcodes.status === 'rejected' && fromWikipedia.status === 'rejected') {
      const wikiFailure = failureOf(fromWikipedia);
      throw wikiFailure.reason === 'offline' ? wikiFailure : failureOf(fromBarcodes);
    }
    if (fromBarcodes.status === 'rejected') throw failureOf(fromBarcodes);
    if (fromWikipedia.status === 'rejected') throw failureOf(fromWikipedia);
    return [];
  };
}
