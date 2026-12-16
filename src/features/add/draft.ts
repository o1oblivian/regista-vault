import { DEFAULT_WARRANTY_MONTHS, newSpecRow, type AssetFormValues } from '@/features/assets/form/formValues';
import { DEFAULT_LOCATIONS } from '@/features/catalog/logic/defaultLocations';
import { inferSpec } from '@/features/catalog/logic/specHeuristics';
import { modelDisplayName } from '@/features/catalog/models/modelCatalog';
import { type ModelSpec } from '@/features/catalog/models/modelTypes';
import { findKnownWarranty } from '@/features/catalog/online/knownWarranties';
import { onlineProductToSpec } from '@/features/catalog/online/onlineProductToSpec';
import type { OnlineProduct } from '@/features/catalog/online/upcItemDb';
import { addMonthsIso, isValidIsoDate } from '@/lib/dates';
import { parseMoneyInput } from '@/lib/money';
import { ASSET_CATEGORIES, type AssetCategory } from '@/types/asset';

/**
 * What the Add screen hands to the item form. Route params can only be strings, so every field is one;
 * all of them are optional and the form falls back to its own defaults for any that are missing.
 */
export type AddDraft = {
  name?: string;
  brand?: string;
  modelNumber?: string;
  category?: string;
  /** An https image URL; it is downloaded when the item is saved. */
  photo?: string;
  /** `'1'` when `photo` is the category's picture and not this product's. The confirm screen says so. */
  photoIsStandIn?: string;
  warrantyMonths?: string;
  serviceDays?: string;
  serviceTask?: string;
  /** First service as an ISO date. Setting it is what schedules the service and its reminders. */
  nextService?: string;
  /** `YYYY-MM-DD` from a scanned code. */
  purchaseDate?: string;
  /** The amount paid, read off a receipt. The form still shows it for the owner to confirm or change. */
  price?: string;
  /** The tax printed on the receipt, when one was read. */
  gst?: string;
  /** Whether that tax is inside the price, on top, or not shown. */
  priceTax?: 'included' | 'extra' | 'hidden';
  /** The seller, read off a receipt. */
  store?: string;
  /** Free text from a scanned code, kept with the service notes for review. */
  notes?: string;
  /** The page the code pointed at. Stored as a Source spec so it can be checked before saving. */
  sourceUrl?: string;
  /** JSON array of `{ key, value }` pairs taken from the code or the page. */
  specsJson?: string;
};

const NOT_SPECIFIED = 'Not specified';

/** A draft from a catalog or online spec: the name, brand, model, photo and the category's usual warranty and service. */
export function draftFromSpec(spec: ModelSpec): AddDraft {
  return {
    name: modelDisplayName(spec),
    brand: spec.brand,
    modelNumber: spec.defaultRefNumber === NOT_SPECIFIED ? '' : spec.defaultRefNumber,
    category: spec.category,
    photo: spec.imageUrl || undefined,
    ...(spec.imageUrl && spec.imageIsStandIn ? { photoIsStandIn: '1' } : {}),
    warrantyMonths: String(spec.warrantyMonths),
    serviceDays: String(spec.maintenanceSchedule.intervalDays),
    serviceTask: spec.maintenanceSchedule.taskName,
  };
}

/**
 * A draft from a name the person typed when no product could be looked up: category, warranty and service are
 * inferred from the words, and the manufacturer's published warranty is used when the brand is on the list.
 */
export function draftFromTypedName(text: string): { draft: AddDraft; warrantyNote: string } {
  const name = text.trim().replace(/\s+/g, ' ');
  const spec = inferSpec(name).spec;
  const known = findKnownWarranty({ title: name, brand: spec.brand, model: '' });
  return {
    draft: { ...draftFromSpec(spec), name, modelNumber: '', photo: undefined, photoIsStandIn: undefined, ...(known ? { warrantyMonths: String(known.months) } : {}) },
    warrantyNote: known?.note ?? '',
  };
}

export function draftFromProduct(product: OnlineProduct): AddDraft {
  return draftFromSpec(onlineProductToSpec(product));
}

export function categoryFromDraft(value: string | undefined): AssetCategory | undefined {
  return ASSET_CATEGORIES.find((category) => category === value);
}

function usualPlace(category: AssetCategory | ''): string {
  return category === '' ? '' : DEFAULT_LOCATIONS[category];
}

function positiveInt(value: string | undefined): number | undefined {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
}

function parsedSpecs(raw: string | undefined): { key: string; value: string }[] {
  if (!raw) return [];
  try {
    const data: unknown = JSON.parse(raw);
    if (!Array.isArray(data)) return [];
    return data.flatMap((item) => {
      if (!item || typeof item !== 'object') return [];
      const row = item as { key?: unknown; value?: unknown };
      const key = typeof row.key === 'string' ? row.key.trim() : '';
      const value = typeof row.value === 'string' ? row.value.trim() : '';
      return key !== '' && value !== '' ? [{ key, value }] : [];
    });
  } catch {
    return [];
  }
}

function withSpecs(base: AssetFormValues['specs'], incoming: { key: string; value: string }[], sourceUrl: string | undefined) {
  const rows = [...base];
  const extras = sourceUrl ? [{ key: 'Source', value: sourceUrl }, ...incoming] : incoming;
  let changed = false;
  for (const row of extras) {
    const already = rows.some((item) => item.key.trim().toLowerCase() === row.key.toLowerCase() && item.value.trim() !== '');
    if (already) continue;
    const blank = rows.findIndex((item) => item.key.trim() === '' && item.value.trim() === '');
    const spec = newSpecRow(row.key, row.value);
    if (blank === -1) rows.push(spec);
    else rows.splice(blank, 0, spec);
    changed = true;
  }
  return changed ? rows : base;
}

/** Lays a draft over a form's starting values. Anything the draft does not say is left as it was. */
export function applyDraft(base: AssetFormValues, draft: AddDraft): AssetFormValues {
  const category = categoryFromDraft(draft.category) ?? base.category;
  const months = positiveInt(draft.warrantyMonths);
  const serviceDays = positiveInt(draft.serviceDays);
  const purchaseDate = draft.purchaseDate && isValidIsoDate(draft.purchaseDate) ? draft.purchaseDate : base.purchaseDate;
  const warrantyEndDate = months
    ? addMonthsIso(purchaseDate, months)
    : purchaseDate !== base.purchaseDate
      ? addMonthsIso(purchaseDate, DEFAULT_WARRANTY_MONTHS)
      : base.warrantyEndDate;
  const notes = draft.notes?.trim();

  return {
    ...base,
    name: draft.name ?? base.name,
    brand: draft.brand ?? base.brand,
    modelNumber: draft.modelNumber ?? base.modelNumber,
    category,
    photoUri: draft.photo ?? base.photoUri,
    purchaseDate,
    purchasePrice: draft.price && parseMoneyInput(draft.price) !== null ? draft.price : base.purchasePrice,
    gstPaid: draft.gst && parseMoneyInput(draft.gst) !== null ? draft.gst : base.gstPaid,
    priceTax: draft.priceTax ?? base.priceTax,
    store: draft.store?.trim() ? draft.store.trim() : base.store,
    location: base.location === '' ? usualPlace(category) : base.location,
    warrantyEndDate,
    maintenanceIntervalDays: serviceDays ? String(serviceDays) : base.maintenanceIntervalDays,
    serviceNotes: notes ? notes : (draft.serviceTask ?? base.serviceNotes),
    nextServiceDate: draft.nextService ?? base.nextServiceDate,
    specs: withSpecs(base.specs, parsedSpecs(draft.specsJson), draft.sourceUrl),
  };
}
