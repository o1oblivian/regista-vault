import type { AssetCategory } from '@/types/asset';

import { APPLIANCE_MODELS } from './models/appliances';
import { BAG_MODELS } from './models/bags';
import { ELECTRONIC_MODELS } from './models/electronics';
import { HOME_MODELS } from './models/home';
import { TOOL_MODELS } from './models/tools';
import { WATCH_MODELS } from './models/watches';

/** The recurring service a model needs. Costs are typical in whole AUD. */
export interface MaintenanceSchedule {
  intervalDays: number;
  taskName: string;
  estimatedCost: number;
}

/** One catalog model: everything needed to create a passport without typing. */
export interface ModelSpec {
  id: string;
  brand: string;
  modelName: string;
  /** Common names people type that aren't on the model label, e.g. "LG television". */
  searchTerms?: string;
  category: AssetCategory;
  /** Manufacturer reference or model code, shown as `Ref. …`. */
  defaultRefNumber: string;
  /** Typical street price in whole AUD, an estimate and not a quote. */
  estimatedPrice: number;
  warrantyMonths: number;
  maintenanceSchedule: MaintenanceSchedule;
  /** Representative studio photo (Unsplash, 800px wide). */
  imageUrl: string;
  /**
   * Set when `imageUrl` shows the kind of product (a speaker, a laptop) and not this model, so the screen that
   * shows it can say so. Left out when the photo is of the product itself.
   */
  imageIsStandIn?: boolean;
}

/** Flagship models across watches, tech, appliances, luxury bags and tools, plus everyday home items. */
export const MODEL_CATALOG: readonly ModelSpec[] = [
  ...WATCH_MODELS,
  ...ELECTRONIC_MODELS,
  ...APPLIANCE_MODELS,
  ...BAG_MODELS,
  ...TOOL_MODELS,
  ...HOME_MODELS,
];

export function findModel(id: string): ModelSpec | undefined {
  return MODEL_CATALOG.find((model) => model.id === id);
}

/** "Rolex Submariner Date": the brand once, even when the model name already starts with it. */
export function modelDisplayName({ brand, modelName }: Pick<ModelSpec, 'brand' | 'modelName'>): string {
  return modelName.toLowerCase().startsWith(brand.toLowerCase()) ? modelName : `${brand} ${modelName}`;
}
