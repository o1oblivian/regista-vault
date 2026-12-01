import { modelDisplayName, type ModelSpec } from '@/data/modelCatalog';
import { addMonthsIso } from '@/lib/dates';
import { inferSpec } from '../catalog/logic/specHeuristics';
import { findKnownWarranty } from '../catalog/online/knownWarranties';
import { ASSET_CATEGORIES, type AssetCategory } from '@/types/asset';

import type { AssetFormValues } from '../assets/form/formValues';
import { DEFAULT_LOCATIONS } from '../catalog/logic/defaultLocations';
import { onlineProductToSpec } from '../catalog/online/onlineProductToSpec';
import type { OnlineProduct } from '../catalog/online/upcItemDb';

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
  warrantyMonths?: string;
  serviceDays?: string;
  serviceTask?: string;
  /** First service as an ISO date. Setting it is what schedules the service and its reminders. */
  nextService?: string;
};

const NOT_SPECIFIED = 'Not specified';

/** A draft from a catalog or online spec: the name, brand, model, photo and the category's usual warranty and service. */
export function draftFromSpec(spec: ModelSpec): AddDraft {
  return {
    name: modelDisplayName(spec),
    brand: spec.brand,
    modelNumber: spec.defaultRefNumber === NOT_SPECIFIED ? '' : spec.defaultRefNumber,
    category: spec.category,
    photo: spec.imageUrl,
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
    draft: { ...draftFromSpec(spec), name, modelNumber: '', photo: undefined, ...(known ? { warrantyMonths: String(known.months) } : {}) },
    warrantyNote: known?.note ?? '',
  };
}

export function draftFromProduct(product: OnlineProduct): AddDraft {
  return draftFromSpec(onlineProductToSpec(product));
}

function asCategory(value: string | undefined): AssetCategory | undefined {
  return ASSET_CATEGORIES.find((category) => category === value);
}

function positiveInt(value: string | undefined): number | undefined {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
}

/** Lays a draft over a form's starting values. Anything the draft does not say is left as it was. */
export function applyDraft(base: AssetFormValues, draft: AddDraft): AssetFormValues {
  const category = asCategory(draft.category) ?? base.category;
  const months = positiveInt(draft.warrantyMonths);
  const serviceDays = positiveInt(draft.serviceDays);

  return {
    ...base,
    name: draft.name ?? base.name,
    brand: draft.brand ?? base.brand,
    modelNumber: draft.modelNumber ?? base.modelNumber,
    category,
    photoUri: draft.photo ?? base.photoUri,
    location: base.location === '' ? DEFAULT_LOCATIONS[category] : base.location,
    warrantyEndDate: months ? addMonthsIso(base.purchaseDate, months) : base.warrantyEndDate,
    maintenanceIntervalDays: serviceDays ? String(serviceDays) : base.maintenanceIntervalDays,
    serviceNotes: draft.serviceTask ?? base.serviceNotes,
    nextServiceDate: draft.nextService ?? base.nextServiceDate,
  };
}
