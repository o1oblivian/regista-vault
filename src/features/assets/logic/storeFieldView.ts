import { sourceUrlFromRows } from '@/domain/stores/badge';

import { matchRetailer, resolveStoreName, type Retailer } from './retailers';

export interface StoreFieldView {
  /** Name used for the leading badge: matched official name, or the typed shop name. */
  badgeName: string;
  /** Shop recognised from the typed text, or from the Source URL when the field is empty. */
  matched?: Retailer;
  sourceRetailer?: Retailer;
  /** Resolved shop name for display elsewhere; never shown as a caption under the field. */
  sourceName: string;
  /** The helper caption under Purchased from stays off. */
  showCaption: false;
}

/** Presentation values for the Purchased from field; no extra caption line under the input. */
export function storeFieldView(store: string, specs: readonly { key: string; value: string }[]): StoreFieldView {
  const sourceUrl = sourceUrlFromRows(specs);
  const sourceRetailer = sourceUrl ? matchRetailer(sourceUrl) : undefined;
  const matched = matchRetailer(store) ?? (store.trim() === '' ? sourceRetailer : undefined);
  return {
    badgeName: matched?.name ?? store.trim(),
    matched,
    sourceRetailer,
    sourceName: resolveStoreName(store, sourceUrl),
    showCaption: false,
  };
}
