import { normalizeText, searchCatalog } from '@/features/catalog/logic/fuzzySearch';
import { modelDisplayName } from '@/features/catalog/models/modelCatalog';
import { type ModelSpec } from '@/features/catalog/models/modelTypes';
import type { OnlineProduct } from '@/features/catalog/online/upcItemDb';
import { catalogIdentity } from '@/services/productCatalogSearch';

type Match = { local: ModelSpec } | { live: OnlineProduct };

/** Synchronous even on the first keystrokes. Keep rows in place as live matches arrive. */
export function productMatches(query: string, live: readonly OnlineProduct[] = []): Match[] {
  if (normalizeText(query).length < 2) return [];
  const matches = new Map<string, Match>();
  for (const local of searchCatalog(query, 'all').slice(0, 6)) {
    matches.set(catalogIdentity(modelDisplayName(local), local.brand), { local });
  }
  const seenIds = new Set<string>();
  for (const product of live) {
    if (seenIds.has(product.id)) continue;
    seenIds.add(product.id);
    const identity = catalogIdentity(product.title, product.brand);
    // A verified barcode is useful downstream. Otherwise keep the curated spec for this model.
    if (!matches.has(identity) || /^\d{8,14}$/.test(product.id)) matches.set(identity, { live: product });
  }
  return [...matches.values()];
}
