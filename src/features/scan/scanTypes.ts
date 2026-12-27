/**
 * What a scan resolves to and the lookups it is allowed to make.
 */

import { type CatalogQuery, type CatalogSheet } from '@/features/catalog/online/icecat';
import type { OnlineProduct } from '@/features/catalog/online/upcItemDb';
import type { AssetCategory } from '@/types/asset';

/** Shown on the scanner while stage 2 asks the open catalog and the page. */
export const FETCHING_PRODUCT_DETAILS = 'Fetching product details...';

/**
 * What the catalogs said about the scanned code.
 * - `found`: a catalog lists it.
 * - `not-found`: the catalogs answered and none lists it.
 * - `busy`: a free catalog's daily or per-minute allowance is used up, so the answer is unknown.
 * - `unreachable`: the lookup could not be made at all (no connection, a timeout, a service error).
 */
export type CodeLookupStatus = 'found' | 'not-found' | 'busy' | 'unreachable';

export interface CodeLookup {
  /** The barcode, or the code text, that was looked up. */
  code: string;
  status: CodeLookupStatus;
}

export interface ResolvedScan {
  /** Set whenever a code was scanned, so the form can say why a field is empty instead of leaving it blank. */
  lookup?: CodeLookup;
  name?: string;
  brand?: string;
  modelNumber?: string;
  serialNumber?: string;
  /** Normalized product number carried by the code or payload. */
  gtin?: string;
  /** Lot, batch or purchase-order number, separate from the unit serial. */
  batchLot?: string;
  /** Production/packaging date from the code or payload, as `YYYY-MM-DD`. */
  manufactureDate?: string;
  /** Expiry or best-before date from the code or payload, as `YYYY-MM-DD`. */
  expiryDate?: string;
  /** Manual link carried by the code, a catalog sheet or the page. */
  manualUrl?: string;
  /** Set when the code, the page, or a known maker points at one. Otherwise the form leaves it unchosen. */
  category?: AssetCategory;
  /**
   * What the scan knows about the kind of item, kept even when it was not clear enough to choose a category. The
   * category step reads it with the typed name to rank its suggestions, including on a plan that files differently.
   */
  categoryHint?: { listing: string; remembered?: AssetCategory };
  purchaseDate?: string;
  /** Set only from the code itself or a manufacturer rule that matched the name. */
  warrantyMonths?: number;
  /** Real setup steps when the code or page listed them, otherwise a note the code carried. */
  notes?: string;
  /** A price printed on the code or label. A category estimate is not a price. */
  price?: string;
  photo?: string;
  specs: { key: string; value: string }[];
  /**
   * Names that came from the printed label alone, with no catalog behind them. A name still equal to one of these
   * is a placeholder, so a later lookup that finds the real product title may replace it.
   */
  labelNames?: string[];
}

export interface ScanDeps {
  /**
   * Barcode lookup on this device's connection. Null means the catalogs do not list the code. A rejection means they
   * could not be asked; one with `reason: 'rate_limited'` says the allowance is used up. The scan still opens the form.
   */
  lookupBarcode: (code: string) => Promise<OnlineProduct | null>;
  /** Fetches a page the code pointed at. Errors resolve to null. */
  fetchPage?: (url: string) => Promise<string | null>;
  /** Open Icecat on this device's connection. Errors resolve to null. */
  lookupCatalog?: (query: CatalogQuery) => Promise<CatalogSheet | null>;
  /** Name or model search when the code is not a barcode. Errors resolve to an empty list. */
  searchProducts?: (query: string) => Promise<OnlineProduct[]>;
}
