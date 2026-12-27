import { confidentCategory } from '@/features/assets/categorySuggestions';
import { fetchPageText } from '@/features/catalog/online/fetchPage';
import { lookupIcecat, type CatalogQuery } from '@/features/catalog/online/icecat';
import { findKnownWarranty } from '@/features/catalog/online/knownWarranties';
import { parsePageFacts } from '@/features/catalog/online/pageFacts';
import { bestHttpsImage } from '@/features/catalog/online/productImage';
import type { OnlineProduct } from '@/features/catalog/online/upcItemDb';
import { isListingPage } from '@/features/capture/autofill/productFacts';
import { normalizeGtin } from '@/lib/identifiers';
import { withTimeout } from '@/lib/withTimeout';

import { looksLikeStreetAddress } from './label/address';
import { labelHasIdentity, parseLabelText, type LabelReading } from './label/labelText';
import { brandFromSearch, listingAgreesWithLabel } from './label/listings';
import { wholeProductName } from './label/names';
import { parseQrAssetPayload } from './qrPayload';
import { addSpec, clean, formatSteps, matchListedProduct, presentName, serialForForm, withBrand } from './scanFields';
import { canAskCatalog, isRegistrationUrl, pageUrl, siteHint } from './scanPage';
import { type CodeLookup, type ResolvedScan, type ScanDeps } from './scanTypes';
import { productCodeFromScan } from './scannedCode';

/** Why a barcode lookup rejected: a free catalog's allowance, or anything else that kept it from answering. */
function failureOf(error: unknown): 'busy' | 'unreachable' {
  return (error as { reason?: unknown } | null)?.reason === 'rate_limited' ? 'busy' : 'unreachable';
}

/** The longest a scan waits for searches to vouch for a brand read off a logo. */
const BRAND_SEARCH_MS = 2_500;

/**
 * The longest "Fetching product details" waits on any one catalog, page, or search.
 * A miss inside this window opens the product page instead of holding the scan.
 */
const SCAN_NETWORK_MS = 3_500;

function orSoon<T>(work: Promise<T>, fallback: T, ms: number): Promise<T> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(fallback), ms);
    work.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      () => {
        clearTimeout(timer);
        resolve(fallback);
      }
    );
  });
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
  const code = productCodeFromScan(text) ?? payload.gtin ?? null;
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

  const missedBarcode = { listing: null as OnlineProduct | null, failure: undefined as 'busy' | 'unreachable' | undefined };
  const [barcodeAnswer, pageBody, earlySheet, searched] = await Promise.all([
    code
      ? orSoon(
          deps.lookupBarcode(code).then(
            (listing) => ({ listing, failure: undefined as 'busy' | 'unreachable' | undefined }),
            (error: unknown) => ({ listing: null, failure: failureOf(error) })
          ),
          missedBarcode,
          SCAN_NETWORK_MS
        )
      : Promise.resolve(missedBarcode),
    url ? orSoon(fetchPage(url).catch(() => null), null, SCAN_NETWORK_MS) : Promise.resolve(null),
    canAskCatalog(earlyQuery) ? orSoon(lookupCatalog(earlyQuery).catch(() => null), null, SCAN_NETWORK_MS) : Promise.resolve(null),
    orSoon(runSearch, [] as OnlineProduct[], SCAN_NETWORK_MS),
  ]);
  const product = barcodeAnswer.listing;
  // A barcode that no catalog lists says nothing about the product, but the label may: its model number finds the
  // listing a barcode search could not. Skipped when the lookup could not even be made, since a search cannot either.
  const viaLabel =
    code && !product && barcodeAnswer.failure !== 'unreachable' && searchNeedle.length >= 4 && deps.searchProducts
      ? await orSoon(deps.searchProducts(searchQuery || searchNeedle).catch(() => [] as OnlineProduct[]), [] as OnlineProduct[], SCAN_NETWORK_MS)
      : [];
  // A barcode, a page or a catalog entry for some other product must not rename an item whose label says what it is.
  const found = product ?? matchListedProduct(searchNeedle, [...searched, ...viaLabel]);
  const listed = found && listingAgreesWithLabel(reading, found) ? found : null;
  const read = pageBody ? parsePageFacts(pageBody) : null;
  const page = read && listingAgreesWithLabel(reading, { title: read.name, brand: read.brand, model: read.model }) ? read : null;
  // A registration link that only carries parameters is not a product page. Its preview image and copy stay out.
  // A maker's registration host is not a product page, even when the word "register" is missing from it.
  const registration = isRegistrationUrl(url) || Boolean(site);
  const usePage = Boolean(page && (!registration || page.fromProduct) && !(url && isListingPage(url)));
  const learnedBrand = clean(listed?.brand) ?? (usePage ? clean(page?.brand) : undefined);
  const learnedModel = clean(listed?.model) ?? (usePage ? clean(page?.model) : undefined);
  const followUp: CatalogQuery = {
    gtin: code ?? undefined,
    brand: earlyBrand ?? learnedBrand,
    model: earlyModel ?? learnedModel,
  };
  // A GTIN miss can still match once the barcode or the page names the brand and model.
  const gainedModel = Boolean(followUp.brand && followUp.model) && !(earlyBrand && earlyModel);
  // The same short wait as every other stage: a slow catalog costs the sheet, never the scan.
  const foundSheet =
    earlySheet ?? (gainedModel ? await orSoon(lookupCatalog(followUp).catch(() => null), null, SCAN_NETWORK_MS) : null);
  const sheet =
    foundSheet && listingAgreesWithLabel(reading, { title: foundSheet.name, brand: foundSheet.brand, model: foundSheet.model })
      ? foundSheet
      : null;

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
  // A street or an importer line is never that name, even when the reader put the brand in front of it.
  const labelName = reading?.name && !looksLikeStreetAddress(reading.name) ? reading.name : undefined;
  const printedName = labelName ? withBrand(hintedBrand, labelName) : undefined;
  // A scan that was only a code (`X0018ZC68F`, an Amazon warehouse code) tells nothing about what the item is. It stays
  // in the Model field, and the name is left for the label, a catalog or the person rather than filled with the code.
  const onlyACode = earlyModel !== undefined && text.toLowerCase() === earlyModel.toLowerCase();
  const brandedModel = hintedBrand && modelNumber ? `${hintedBrand} ${modelNumber}` : undefined;
  const rawName = named ?? printedName ?? brandedModel ?? (onlyACode ? undefined : modelNumber);
  // A style code that wrapped onto the name line leaves one letter behind (`Omni 9 S`). The name keeps whole words.
  const name = rawName && !looksLikeStreetAddress(rawName) ? wholeProductName(rawName, modelNumber) : brandedModel;
  // A real serial from the code, then the label. A batch or purchase-order number stands in only when there is none.
  const serialNumber = serialForForm(
    reading,
    payload.serialNumber,
    usePage ? page?.serialNumber : undefined,
    code ?? undefined
  );
  const labelNames = reading?.name ? [reading.name, ...(reading.brand ? [withBrand(reading.brand, reading.name)] : [])] : undefined;
  const photo = bestHttpsImage([
    sheet?.imageUrl,
    listed?.imageUrl,
    usePage ? page?.imageUrl : undefined,
    !registration ? page?.previewImage : undefined,
  ]);
  const described = clean(listed?.description) ?? (usePage ? clean(page?.description) : undefined);
  // Only a clear answer is filled in. When two categories are close, the form leaves the choice to the person and
  // shows both, rather than starting them on a wrong one. A listing's prose is left out: it names other products.
  // The listing's title is not repeated here: it is almost always the name already, and counting it twice would let its
  // nouns outweigh the maker. What a listing adds is where its catalog files the product.
  const listingText = [clean(sheet?.categoryName), clean(listed?.categoryPath)].filter(Boolean).join(' ');
  const remembered = listed?.ownCategory;
  const category =
    confidentCategory({
      name,
      brand: hintedBrand,
      modelNumber,
      listing: listingText,
      label: reading ? labelText : undefined,
      remembered,
    })?.category ??
    site?.category ??
    (/ninja/i.test(hintedBrand ?? '') ? 'appliances' : undefined);
  const categoryHint = listingText !== '' || remembered ? { listing: listingText, ...(remembered ? { remembered } : {}) } : undefined;
  const known = findKnownWarranty({ title: name ?? '', brand: hintedBrand ?? '', model: modelNumber ?? '' });

  const specs: ResolvedScan['specs'] = [];
  for (const row of payload.specs ?? []) addSpec(specs, row.key, row.value);
  for (const row of sheet?.specs ?? []) addSpec(specs, row.key, row.value);
  if (usePage) for (const row of page?.specs ?? []) addSpec(specs, row.key, row.value);
  if (described && described.toLowerCase() !== name?.toLowerCase()) addSpec(specs, 'Description', described);
  if (chosen.size) addSpec(specs, 'Size', chosen.size);
  const gtin = normalizeGtin(code ?? '') ?? clean(payload.gtin);
  if (code) addSpec(specs, 'Barcode', code);
  const batchLot = clean(reading?.batch) ?? clean(payload.batchLot);
  if (batchLot) addSpec(specs, 'Batch / PO', batchLot);
  const manufactureDate = clean(payload.manufactureDate);
  if (manufactureDate) addSpec(specs, 'Manufacture date', manufactureDate);
  const expiryDate = clean(payload.expiryDate);
  if (expiryDate) addSpec(specs, 'Expiry', expiryDate);
  for (const fact of reading?.facts ?? []) addSpec(specs, fact.key, fact.value);
  if (url) addSpec(specs, 'Source', url);
  const manual = clean(payload.manualUrl) ?? sheet?.manualUrl ?? (usePage ? page?.manualUrl : undefined);
  if (manual) addSpec(specs, 'Manual', manual);

  const pageSteps = usePage ? (page?.setupSteps ?? []) : [];
  const steps = formatSteps([...(payload.setupSteps ?? []), ...pageSteps].filter((step, index, all) => all.indexOf(step) === index));
  if (payload.notes && steps) addSpec(specs, 'Notes', payload.notes);

  const lookup: CodeLookup | undefined = code
    ? { code, status: product ? 'found' : (barcodeAnswer.failure ?? 'not-found') }
    : onlyACode
      ? { code: text, status: listed ? 'found' : 'not-found' }
      : undefined;

  return {
    ...(lookup ? { lookup } : {}),
    name,
    brand: hintedBrand,
    modelNumber,
    serialNumber,
    ...(gtin ? { gtin } : {}),
    ...(batchLot ? { batchLot } : {}),
    ...(manufactureDate ? { manufactureDate } : {}),
    ...(expiryDate ? { expiryDate } : {}),
    ...(manual ? { manualUrl: manual } : {}),
    category,
    ...(categoryHint ? { categoryHint } : {}),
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
