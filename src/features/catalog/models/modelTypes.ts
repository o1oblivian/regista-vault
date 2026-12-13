import type { AssetCategory } from '@/types/asset';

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
