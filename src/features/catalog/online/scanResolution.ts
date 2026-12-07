import { applyDraft, type AddDraft } from '@/features/add/draft';
import type { AssetFormValues } from '@/features/assets/form/formValues';
import { detectCategoryFromText } from '@/features/catalog/logic/specHeuristics';
import type { AssetCategory } from '@/types/asset';

import { fetchPageText } from './fetchPage';
import { lookupIcecat, type CatalogQuery, type CatalogSheet } from './icecat';
import { findKnownWarranty } from './knownWarranties';
import { parsePageFacts } from './pageFacts';
import { parseQrAssetPayload, type QrAssetPayload } from './qrPayload';
import { productCodeFromScan } from './scannedCode';
import { looksLikeLocator, tidy } from './textClean';
import type { OnlineProduct } from './upcItemDb';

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
  photo?: string;
  specs: { key: string; value: string }[];
}

export interface ScanDeps {
  /** Barcode lookup on this device's connection. Errors resolve to null. */
  lookupBarcode: (code: string) => Promise<OnlineProduct | null>;
  /** Fetches a page the code pointed at. Errors resolve to null. */
  fetchPage?: (url: string) => Promise<string | null>;
  /** Open Icecat on this device's connection. Errors resolve to null. */
  lookupCatalog?: (query: CatalogQuery) => Promise<CatalogSheet | null>;
}

function clean(value: string | undefined): string | undefined {
  const text = value ? tidy(value) : '';
  if (text === '' || looksLikeLocator(text)) return undefined;
  return text;
}

function cleanPhoto(value: string | undefined): string | undefined {
  const text = value?.trim();
  return text && /^https?:\/\//i.test(text) ? text : undefined;
}

/** Makers whose registration codes name the brand and the kind of gear, without inventing a photo or a spec. */
const SITE_HINTS: { host: RegExp; brand: string; category: AssetCategory }[] = [
  { host: /(^|\.)(ninjakitchen|sharkninja|registeryourninja)\./i, brand: 'Ninja', category: 'appliances' },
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

/**
 * Stage 1 reads identifiers off the code. Stage 2 asks Open Icecat and the page on this device's
 * connection, and keeps only fields they actually return. A miss still opens the form.
 */
export async function resolveScan(raw: string, deps: ScanDeps): Promise<ResolvedScan> {
  const text = raw.trim();
  const payload = parseQrAssetPayload(text);
  const code = productCodeFromScan(text);
  const url = pageUrl(text, payload);
  const fetchPage = deps.fetchPage ?? fetchPageText;
  const lookupCatalog = deps.lookupCatalog ?? lookupIcecat;
  const site = siteHint(url);
  const earlyModel = clean(payload.model);
  const earlyName = clean(payload.name);
  const earlyBrand = clean(payload.brand) ?? site?.brand ?? (earlyName && /^ninja\b/i.test(earlyName) ? 'Ninja' : undefined);
  const earlyQuery: CatalogQuery = { gtin: code ?? undefined, brand: earlyBrand, model: earlyModel };

  const [product, pageBody, earlySheet] = await Promise.all([
    code ? deps.lookupBarcode(code).catch(() => null) : Promise.resolve(null),
    url ? fetchPage(url).catch(() => null) : Promise.resolve(null),
    canAskCatalog(earlyQuery) ? lookupCatalog(earlyQuery).catch(() => null) : Promise.resolve(null),
  ]);
  const page = pageBody ? parsePageFacts(pageBody) : null;
  // A registration link that only carries parameters is not a product page. Its preview image and copy stay out.
  const registration = isRegistrationUrl(url);
  const usePage = Boolean(page && (!registration || page.fromProduct));
  const learnedBrand = clean(product?.brand) ?? (usePage ? clean(page?.brand) : undefined);
  const learnedModel = clean(product?.model) ?? (usePage ? clean(page?.model) : undefined);
  const followUp: CatalogQuery = {
    gtin: code ?? undefined,
    brand: earlyBrand ?? learnedBrand,
    model: earlyModel ?? learnedModel,
  };
  // A GTIN miss can still match once the barcode or the page names the brand and model.
  const gainedModel = Boolean(followUp.brand && followUp.model) && !(earlyBrand && earlyModel);
  const sheet = earlySheet ?? (gainedModel ? await lookupCatalog(followUp).catch(() => null) : null);

  const modelNumber = earlyModel ?? clean(sheet?.model) ?? learnedModel;
  const brand = clean(payload.brand) ?? clean(sheet?.brand) ?? learnedBrand ?? earlyBrand;
  const named = earlyName ?? clean(sheet?.name) ?? clean(product?.title) ?? (usePage ? clean(page?.name) : undefined);
  const hintedBrand = brand ?? (named && /^ninja\b/i.test(named) ? 'Ninja' : undefined);
  const name = named ?? (hintedBrand && modelNumber ? `${hintedBrand} ${modelNumber}` : undefined);
  const serialNumber = clean(payload.serialNumber) ?? (usePage ? clean(page?.serialNumber) : undefined);
  const photo =
    cleanPhoto(sheet?.imageUrl) ??
    cleanPhoto(product?.imageUrl) ??
    (usePage ? cleanPhoto(page?.imageUrl) : undefined) ??
    (!registration ? cleanPhoto(page?.previewImage) : undefined);
  const category =
    detectCategoryFromText([name, hintedBrand, modelNumber, sheet?.categoryName].filter(Boolean).join(' ')) ??
    site?.category ??
    (/ninja/i.test(hintedBrand ?? '') ? 'appliances' : undefined);
  const known = findKnownWarranty({ title: name ?? '', brand: hintedBrand ?? '', model: modelNumber ?? '' });

  const specs: ResolvedScan['specs'] = [];
  for (const row of payload.specs ?? []) addSpec(specs, row.key, row.value);
  for (const row of sheet?.specs ?? []) addSpec(specs, row.key, row.value);
  if (usePage) for (const row of page?.specs ?? []) addSpec(specs, row.key, row.value);
  if (code) addSpec(specs, 'Barcode', code);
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
    photo,
    specs,
  };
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
    photo: scan.photo,
    specsJson: scan.specs.length > 0 ? JSON.stringify(scan.specs) : undefined,
  };
}

/**
 * Fills empty form fields from a scan. A name, brand, model, serial or note the person already
 * typed stays as they left it. Specs are added beside existing ones, never replaced with guesses.
 */
export function applyResolvedScan(base: AssetFormValues, scan: ResolvedScan): AssetFormValues {
  const next = applyDraft(base, {
    ...draftFromScan(scan),
    name: base.name.trim() ? undefined : scan.name,
    brand: base.brand.trim() ? undefined : scan.brand,
    modelNumber: base.modelNumber.trim() ? undefined : scan.modelNumber,
    category: base.category === '' ? scan.category : undefined,
    notes: base.serviceNotes.trim() ? undefined : scan.notes,
    photo: base.photoUri.trim() ? undefined : scan.photo,
  });
  return {
    ...next,
    serialNumber: base.serialNumber.trim() ? base.serialNumber : (scan.serialNumber ?? base.serialNumber),
    warrantyEndDate: scan.warrantyMonths || scan.purchaseDate ? next.warrantyEndDate : base.warrantyEndDate,
  };
}
