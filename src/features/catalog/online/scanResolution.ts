import { applyDraft, type AddDraft } from '@/features/add/draft';
import type { AssetFormValues } from '@/features/assets/form/formValues';
import { detectCategoryFromText } from '@/features/catalog/logic/specHeuristics';
import { withTimeout } from '@/lib/with-timeout';
import type { AssetCategory } from '@/types/asset';

import { fetchPageText } from './fetchPage';
import { lookupIcecat, type CatalogQuery, type CatalogSheet } from './icecat';
import { findKnownWarranty } from './knownWarranties';
import { brandFromSearch, labelHasIdentity, parseLabelText, type LabelReading } from './labelText';
import { parsePageFacts } from './pageFacts';
import { bestHttpsImage } from './productImage';
import { parseQrAssetPayload, type QrAssetPayload } from './qrPayload';
import { productCodeFromScan } from './scannedCode';
import { looksLikeLocator, productTitleParts, tidy } from './textClean';
import type { OnlineProduct } from './upcItemDb';

function normCode(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '');
}

/**
 * The listed product that actually matches a scanned model or name.
 * The first search hit is ignored when it does not contain that code.
 */
export function matchListedProduct(needle: string, products: readonly OnlineProduct[]): OnlineProduct | null {
  const want = normCode(needle);
  if (want.length < 4) return null;
  let best: { product: OnlineProduct; score: number } | null = null;
  for (const product of products) {
    const model = normCode(product.model);
    const title = normCode(product.title);
    let score = 0;
    if (model.length >= 4 && (model === want || want.startsWith(model) || model.startsWith(want))) score = 5;
    else if (title.includes(want)) score = 4;
    else if (model.length >= 4 && want.includes(model)) score = 3;
    if (score > 0 && (!best || score > best.score)) best = { product, score };
  }
  return best?.product ?? null;
}

function sameText(current: string, incoming: string | undefined): boolean {
  const left = current.trim().toLowerCase();
  const right = incoming?.trim().toLowerCase() ?? '';
  return left !== '' && left === right;
}

/** Shown on the scanner while stage 2 asks the open catalog and the page. */
export const FETCHING_PRODUCT_DETAILS = 'Fetching product details...';

export interface ResolvedScan {
  name?: string;
  brand?: string;
  modelNumber?: string;
  serialNumber?: string;
  /** Set when the code, the page, or a known maker points at one. Otherwise the form leaves it unchosen. */
  category?: AssetCategory;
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
  /** Barcode lookup on this device's connection. Errors resolve to null. */
  lookupBarcode: (code: string) => Promise<OnlineProduct | null>;
  /** Fetches a page the code pointed at. Errors resolve to null. */
  fetchPage?: (url: string) => Promise<string | null>;
  /** Open Icecat on this device's connection. Errors resolve to null. */
  lookupCatalog?: (query: CatalogQuery) => Promise<CatalogSheet | null>;
  /** Name or model search when the code is not a barcode. Errors resolve to an empty list. */
  searchProducts?: (query: string) => Promise<OnlineProduct[]>;
}

function clean(value: string | undefined): string | undefined {
  const text = value ? tidy(value) : '';
  if (text === '' || looksLikeLocator(text)) return undefined;
  return text;
}

/** A catalog or page title with the shop name removed. A trailing size is returned on its own. */
function presentName(value: string | undefined): { title?: string; size?: string } {
  const text = clean(value);
  if (!text) return {};
  const parts = productTitleParts(text);
  const title = clean(parts.title);
  if (!title) return {};
  return { title, ...(parts.size ? { size: parts.size } : {}) };
}

/** Makers whose registration codes name the brand and the kind of gear, without inventing a photo or a spec. */
const SITE_HINTS: { host: RegExp; brand: string; category: AssetCategory }[] = [
  { host: /(^|\.)(ninjakitchen|sharkninja|registeryourninja|registryourninja)\./i, brand: 'Ninja', category: 'appliances' },
];

function siteHint(url: string | undefined): { brand: string; category: AssetCategory } | undefined {
  if (!url) return undefined;
  try {
    const host = new URL(url).hostname;
    return SITE_HINTS.find((hint) => hint.host.test(host));
  } catch {
    return undefined;
  }
}

function isRegistrationUrl(url: string | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return /register|registration|warranty/i.test(`${parsed.hostname}${parsed.pathname}`);
  } catch {
    return false;
  }
}

function addSpec(specs: ResolvedScan['specs'], key: string, value: string | undefined): void {
  const raw = value?.trim() ?? '';
  const detail = /^https?:\/\//i.test(raw) ? raw : tidy(raw);
  const name = tidy(key);
  if (name === '' || detail === '') return;
  if (specs.some((row) => row.key.toLowerCase() === name.toLowerCase())) return;
  specs.push({ key: name, value: detail });
}

function formatSteps(steps: readonly string[] | undefined): string | undefined {
  if (!steps || steps.length === 0) return undefined;
  if (steps.length === 1) return steps[0];
  return steps.map((step, index) => `${index + 1}. ${step}`).join('\n');
}

function pageUrl(text: string, payload: QrAssetPayload): string | undefined {
  if (payload.sourceUrl) return payload.sourceUrl;
  try {
    const url = new URL(text);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}

function canAskCatalog(query: CatalogQuery): boolean {
  return Boolean(query.gtin || (query.brand && query.model));
}

/** The longest a scan waits for searches to vouch for a brand read off a logo. */
const BRAND_SEARCH_MS = 7000;

/** A name with its brand in front, unless it already starts with it. */
function withBrand(brand: string | undefined, name: string): string {
  if (!brand || name.toLowerCase().startsWith(brand.toLowerCase())) return name;
  return `${brand} ${name}`;
}

/**
 * The brand behind a logo on the label. A logo is only text, so a word counts when product listings for the same
 * name or model put it in front. With no search, or no agreement, there is no brand rather than a guess.
 */
async function brandFromLogo(
  reading: LabelReading,
  search: ((query: string) => Promise<OnlineProduct[]>) | undefined
): Promise<string | undefined> {
  if (!search || reading.brandCandidates.length === 0) return undefined;
  // The scanner is waiting on this. A slow search costs the brand, not the scan.
  return withTimeout(() => brandFromSearch(reading, search), 'scan.brand', BRAND_SEARCH_MS).catch(() => undefined);
}

/**
 * Stage 1 reads identifiers off the code. Stage 2 asks Open Icecat and the page on this device's
 * connection, and keeps only fields they actually return. A miss still opens the form.
 *
 * `labelText` is what an OCR pass read from the product's printed label in the same scan. The code names the
 * product in a catalog; the label names this unit. The catalog wins for the product's name, brand, photo and
 * category. The label wins for the model or style number, and it is the only source of a serial or batch. When
 * the catalog does not know the code, the label alone fills the brand (once listings agree on it), name, model
 * and serial, so a miss loses nothing the label said.
 */
export async function resolveScan(raw: string, deps: ScanDeps, labelText?: string): Promise<ResolvedScan> {
  const text = raw.trim();
  // Words with no model, serial or batch number among them could be anything the camera happened to see: a shelf
  // sign, a page, a table. Such a label is ignored rather than allowed to name the item.
  const parsedLabel = labelText && labelText.trim() !== '' ? parseLabelText(labelText) : undefined;
  const reading = parsedLabel && labelHasIdentity(parsedLabel) ? parsedLabel : undefined;
  const payload = parseQrAssetPayload(text);
  const code = productCodeFromScan(text);
  const url = pageUrl(text, payload);
  const fetchPage = deps.fetchPage ?? fetchPageText;
  const lookupCatalog = deps.lookupCatalog ?? lookupIcecat;
  const site = siteHint(url);
  const earlyModel = clean(payload.model) ?? clean(reading?.modelNumber);
  const earlyName = clean(payload.name);
  const earlyBrand =
    clean(payload.brand) ?? site?.brand ?? (earlyName && /^ninja\b/i.test(earlyName) ? 'Ninja' : undefined) ?? clean(reading?.brand);
  const earlyQuery: CatalogQuery = { gtin: code ?? undefined, brand: earlyBrand, model: earlyModel };
  const searchQuery = [earlyBrand, earlyModel].filter(Boolean).join(' ').trim();
  const searchNeedle = earlyModel || (earlyName && earlyName !== earlyModel ? earlyName : '');
  const runSearch =
    !code && searchNeedle.length >= 4 && deps.searchProducts
      ? deps.searchProducts(searchQuery || searchNeedle).catch(() => [] as OnlineProduct[])
      : Promise.resolve([] as OnlineProduct[]);

  const [product, pageBody, earlySheet, searched] = await Promise.all([
    code ? deps.lookupBarcode(code).catch(() => null) : Promise.resolve(null),
    url ? fetchPage(url).catch(() => null) : Promise.resolve(null),
    canAskCatalog(earlyQuery) ? lookupCatalog(earlyQuery).catch(() => null) : Promise.resolve(null),
    runSearch,
  ]);
  const listed = product ?? matchListedProduct(searchNeedle, searched);
  const page = pageBody ? parsePageFacts(pageBody) : null;
  // A registration link that only carries parameters is not a product page. Its preview image and copy stay out.
  // A maker's registration host is not a product page, even when the word "register" is missing from it.
  const registration = isRegistrationUrl(url) || Boolean(site);
  const usePage = Boolean(page && (!registration || page.fromProduct));
  const learnedBrand = clean(listed?.brand) ?? (usePage ? clean(page?.brand) : undefined);
  const learnedModel = clean(listed?.model) ?? (usePage ? clean(page?.model) : undefined);
  const followUp: CatalogQuery = {
    gtin: code ?? undefined,
    brand: earlyBrand ?? learnedBrand,
    model: earlyModel ?? learnedModel,
  };
  // A GTIN miss can still match once the barcode or the page names the brand and model.
  const gainedModel = Boolean(followUp.brand && followUp.model) && !(earlyBrand && earlyModel);
  const sheet = earlySheet ?? (gainedModel ? await lookupCatalog(followUp).catch(() => null) : null);

  const modelNumber = earlyModel ?? clean(sheet?.model) ?? learnedModel;
  const statedBrand = clean(payload.brand) ?? clean(sheet?.brand) ?? learnedBrand ?? earlyBrand;
  const brand = statedBrand ?? (reading ? await brandFromLogo(reading, deps.searchProducts) : undefined);
  // A bare model code is not a product title. The catalog name wins, then "Brand MODEL", then the code itself
  // so the name step is not left blank.
  const explicitName = earlyName && earlyName.toLowerCase() !== earlyModel?.toLowerCase() ? earlyName : undefined;
  const chosen =
    [presentName(explicitName), presentName(sheet?.name), presentName(listed?.title), usePage ? presentName(page?.name) : {}].find(
      (item) => item.title
    ) ?? {};
  const named = chosen.title;
  const hintedBrand = brand ?? (named && /^ninja\b/i.test(named) ? 'Ninja' : undefined);
  // The label's own name is the last resort: a catalog title is better, and "Brand MODEL" is better than a bare code.
  const printedName = reading?.name ? withBrand(hintedBrand, reading.name) : undefined;
  const name = named ?? printedName ?? (hintedBrand && modelNumber ? `${hintedBrand} ${modelNumber}` : modelNumber);
  // A real serial from the code, then the label. A batch or purchase-order number stands in only when there is none.
  const serialNumber =
    clean(payload.serialNumber) ??
    clean(reading?.serialNumber) ??
    (usePage ? clean(page?.serialNumber) : undefined) ??
    clean(reading?.batch);
  const labelNames = reading?.name ? [reading.name, ...(reading.brand ? [withBrand(reading.brand, reading.name)] : [])] : undefined;
  const photo = bestHttpsImage([
    sheet?.imageUrl,
    listed?.imageUrl,
    usePage ? page?.imageUrl : undefined,
    !registration ? page?.previewImage : undefined,
  ]);
  const described = clean(listed?.description) ?? (usePage ? clean(page?.description) : undefined);
  const category =
    detectCategoryFromText(
      [name, hintedBrand, modelNumber, sheet?.categoryName, listed?.title, listed?.categoryPath, listed?.description, usePage ? page?.description : undefined]
        .filter(Boolean)
        .join(' ')
    ) ??
    site?.category ??
    (/ninja/i.test(hintedBrand ?? '') ? 'appliances' : undefined);
  const known = findKnownWarranty({ title: name ?? '', brand: hintedBrand ?? '', model: modelNumber ?? '' });

  const specs: ResolvedScan['specs'] = [];
  for (const row of payload.specs ?? []) addSpec(specs, row.key, row.value);
  for (const row of sheet?.specs ?? []) addSpec(specs, row.key, row.value);
  if (usePage) for (const row of page?.specs ?? []) addSpec(specs, row.key, row.value);
  if (described && described.toLowerCase() !== name?.toLowerCase()) addSpec(specs, 'Description', described);
  if (chosen.size) addSpec(specs, 'Size', chosen.size);
  if (code) addSpec(specs, 'Barcode', code);
  if (reading?.batch) addSpec(specs, 'Batch / PO', reading.batch);
  if (url) addSpec(specs, 'Source', url);
  const manual = sheet?.manualUrl ?? (usePage ? page?.manualUrl : undefined);
  if (manual) addSpec(specs, 'Manual', manual);

  const pageSteps = usePage ? (page?.setupSteps ?? []) : [];
  const steps = formatSteps([...(payload.setupSteps ?? []), ...pageSteps].filter((step, index, all) => all.indexOf(step) === index));
  if (payload.notes && steps) addSpec(specs, 'Notes', payload.notes);

  return {
    name,
    brand: hintedBrand,
    modelNumber,
    serialNumber,
    category,
    purchaseDate: payload.purchaseDate,
    warrantyMonths: payload.warrantyMonths ?? known?.months,
    notes: steps ?? clean(payload.notes),
    price: payload.price ?? (usePage ? page?.price : undefined),
    photo,
    specs,
    ...(labelNames ? { labelNames } : {}),
  };
}

/** No network. Used so the form can open with what the code itself said, then fill in the rest. */
export const LOCAL_SCAN_DEPS: ScanDeps = {
  lookupBarcode: async () => null,
  fetchPage: async () => null,
  lookupCatalog: async () => null,
  searchProducts: async () => [],
};

const MAX_SCAN_SOURCE = 2000;
const MAX_LABEL_PARAM = 1500;

/**
 * Route params for a new item, including the raw scan, and the label text read in the same scan, so a lookup can
 * finish after the form is open.
 */
export function paramsForNewItem(scan: ResolvedScan, source: string, labelText?: string): Record<string, string> {
  const params = scanFormParams(scan);
  const raw = source.trim();
  if (raw) params.scanSource = raw.slice(0, MAX_SCAN_SOURCE);
  const label = labelText?.trim() ?? '';
  if (label) params.labelText = label.slice(0, MAX_LABEL_PARAM);
  return params;
}

/** Route params for `/asset/new`. Blank fields are left out so the form keeps its own empty defaults. */
export function scanFormParams(scan: ResolvedScan): Record<string, string> {
  const params: Record<string, string> = {};
  if (scan.name) params.name = scan.name;
  if (scan.brand) params.brand = scan.brand;
  if (scan.modelNumber) params.modelNumber = scan.modelNumber;
  if (scan.serialNumber) params.serialNumber = scan.serialNumber;
  if (scan.category) params.category = scan.category;
  if (scan.purchaseDate) params.purchaseDate = scan.purchaseDate;
  if (scan.warrantyMonths) params.warrantyMonths = String(scan.warrantyMonths);
  if (scan.notes) params.notes = scan.notes;
  if (scan.price) params.price = scan.price;
  if (scan.photo) params.photo = scan.photo;
  if (scan.specs.length > 0) params.specsJson = JSON.stringify(scan.specs);
  return params;
}

function draftFromScan(scan: ResolvedScan): AddDraft {
  return {
    name: scan.name,
    brand: scan.brand,
    modelNumber: scan.modelNumber,
    category: scan.category,
    purchaseDate: scan.purchaseDate,
    warrantyMonths: scan.warrantyMonths ? String(scan.warrantyMonths) : undefined,
    notes: scan.notes,
    price: scan.price,
    photo: scan.photo,
    specsJson: scan.specs.length > 0 ? JSON.stringify(scan.specs) : undefined,
  };
}

/** A photo the person took stays. A previous lookup image is replaced, or cleared when this scan has none. */
function photoDraft(current: string, incoming: string | undefined): string | undefined {
  const cur = current.trim();
  if (/^(file|content|ph|assets-library):/i.test(cur)) return undefined;
  if (incoming) return incoming;
  if (/^https?:\/\//i.test(cur)) return '';
  return undefined;
}

/**
 * Fills empty form fields from a scan. A name, brand, model, serial or note the person already
 * typed stays as they left it. Specs are added beside existing ones, never replaced with guesses.
 */
export function applyResolvedScan(base: AssetFormValues, scan: ResolvedScan): AssetFormValues {
  const composed = [scan.brand, scan.modelNumber].filter(Boolean).join(' ');
  // The model code, or a name read off the label before any catalog agreed with it, is only a stand-in. A real
  // product name may replace it; a name the person typed stays.
  const nameIsSeed =
    !base.name.trim() ||
    sameText(base.name, scan.modelNumber) ||
    sameText(base.name, composed) ||
    Boolean(scan.labelNames?.some((labelName) => sameText(base.name, labelName)));
  const next = applyDraft(base, {
    ...draftFromScan(scan),
    name: nameIsSeed ? scan.name : undefined,
    brand: base.brand.trim() ? undefined : scan.brand,
    modelNumber: base.modelNumber.trim() ? undefined : scan.modelNumber,
    category: base.category === '' ? scan.category : undefined,
    notes: base.serviceNotes.trim() ? undefined : scan.notes,
    price: base.purchasePrice.trim() ? undefined : scan.price,
    photo: photoDraft(base.photoUri, scan.photo),
  });
  return {
    ...next,
    serialNumber: base.serialNumber.trim() ? base.serialNumber : (scan.serialNumber ?? base.serialNumber),
    warrantyEndDate: scan.warrantyMonths || scan.purchaseDate ? next.warrantyEndDate : base.warrantyEndDate,
  };
}
