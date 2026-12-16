/**
 * What the app assumes about an item of each category when nothing better is known: its photo, price range and warranty.
 */

import type { AssetCategory } from '@/types/asset';

import { MODEL_IMAGES } from '../models/modelImages';
import { type MaintenanceSchedule } from '../models/modelTypes';

/**
 * "Auto-Fetch Specs" is a rule-based estimator, not a lookup: it never touches the network.
 * It reads the typed name for category cues and known brands, then fills warranty and service
 * defaults from category norms (or from the same brand's catalog models when there are any).
 */
interface CategoryDefaults {
  warrantyMonths: number;
  estimatedPrice: number;
  maintenanceSchedule: MaintenanceSchedule;
  imageUrl: string;
}

const IMG = MODEL_IMAGES;

/** No stock photo suits these, so the item shows the quiet placeholder until the owner adds their own. */
const NO_IMAGE = '';

export const CATEGORY_DEFAULTS: Readonly<Record<AssetCategory, CategoryDefaults>> = {
  footwear: {
    warrantyMonths: 12,
    estimatedPrice: 400,
    maintenanceSchedule: { intervalDays: 365, taskName: 'Clean, condition and check the soles', estimatedCost: 40 },
    imageUrl: NO_IMAGE,
  },
  bags: {
    warrantyMonths: 24,
    estimatedPrice: 3500,
    maintenanceSchedule: { intervalDays: 365, taskName: 'Leather conditioning and inspection', estimatedCost: 150 },
    imageUrl: IMG.handbagBlack,
  },
  accessories: {
    warrantyMonths: 12,
    estimatedPrice: 150,
    maintenanceSchedule: { intervalDays: 365, taskName: 'Clean, condition and inspect', estimatedCost: 20 },
    imageUrl: NO_IMAGE,
  },
  watches: {
    warrantyMonths: 24,
    estimatedPrice: 6000,
    maintenanceSchedule: { intervalDays: 1825, taskName: 'Movement service and water-resistance test', estimatedCost: 650 },
    imageUrl: IMG.diverBlack,
  },
  jewellery: {
    warrantyMonths: 12,
    estimatedPrice: 3000,
    maintenanceSchedule: { intervalDays: 365, taskName: 'Professional clean and setting check', estimatedCost: 120 },
    imageUrl: NO_IMAGE,
  },
  tech: {
    warrantyMonths: 12,
    estimatedPrice: 1800,
    maintenanceSchedule: { intervalDays: 365, taskName: 'Battery and software health check', estimatedCost: 120 },
    imageUrl: IMG.laptopDark,
  },
  electronics: {
    warrantyMonths: 12,
    estimatedPrice: 1200,
    maintenanceSchedule: { intervalDays: 365, taskName: 'Battery health and software update check', estimatedCost: 0 },
    imageUrl: IMG.phone,
  },
  cameras: {
    warrantyMonths: 24,
    estimatedPrice: 2500,
    maintenanceSchedule: { intervalDays: 365, taskName: 'Sensor clean and firmware check', estimatedCost: 150 },
    imageUrl: IMG.mirrorless,
  },
  audio: {
    warrantyMonths: 24,
    estimatedPrice: 900,
    maintenanceSchedule: { intervalDays: 365, taskName: 'Clean, connections and firmware check', estimatedCost: 60 },
    imageUrl: IMG.speakerSmart,
  },
  machinery: {
    warrantyMonths: 36,
    estimatedPrice: 600,
    maintenanceSchedule: { intervalDays: 180, taskName: 'Service and wear-part inspection', estimatedCost: 120 },
    imageUrl: IMG.drillBlue,
  },
  cars: {
    warrantyMonths: 36,
    estimatedPrice: 20000,
    maintenanceSchedule: { intervalDays: 180, taskName: 'Scheduled service', estimatedCost: 350 },
    imageUrl: NO_IMAGE,
  },
  garden: {
    warrantyMonths: 24,
    estimatedPrice: 800,
    maintenanceSchedule: { intervalDays: 365, taskName: 'Service and blade or filter check', estimatedCost: 120 },
    imageUrl: NO_IMAGE,
  },
  safety: {
    warrantyMonths: 12,
    estimatedPrice: 80,
    maintenanceSchedule: { intervalDays: 180, taskName: 'Inspection and expiry check', estimatedCost: 20 },
    imageUrl: NO_IMAGE,
  },
  appliances: {
    warrantyMonths: 24,
    estimatedPrice: 900,
    maintenanceSchedule: { intervalDays: 180, taskName: 'Descale and deep clean', estimatedCost: 90 },
    imageUrl: IMG.espresso,
  },
  mobility: {
    warrantyMonths: 24,
    estimatedPrice: 1800,
    maintenanceSchedule: { intervalDays: 180, taskName: 'Service and brake check', estimatedCost: 120 },
    imageUrl: NO_IMAGE,
  },
  fitness: {
    warrantyMonths: 24,
    estimatedPrice: 1500,
    maintenanceSchedule: { intervalDays: 180, taskName: 'Lubricate, tighten and inspect', estimatedCost: 90 },
    imageUrl: NO_IMAGE,
  },
  gaming: {
    warrantyMonths: 12,
    estimatedPrice: 700,
    maintenanceSchedule: { intervalDays: 365, taskName: 'Clean the vents and update the firmware', estimatedCost: 60 },
    imageUrl: IMG.console,
  },
  outdoor: {
    warrantyMonths: 12,
    estimatedPrice: 600,
    maintenanceSchedule: { intervalDays: 365, taskName: 'Inspect, clean and re-proof', estimatedCost: 60 },
    imageUrl: NO_IMAGE,
  },
  instruments: {
    warrantyMonths: 12,
    estimatedPrice: 1500,
    maintenanceSchedule: { intervalDays: 365, taskName: 'Set-up, tuning and inspection', estimatedCost: 150 },
    imageUrl: NO_IMAGE,
  },
  eyewear: {
    warrantyMonths: 12,
    estimatedPrice: 400,
    maintenanceSchedule: { intervalDays: 365, taskName: 'Frame adjustment and lens check', estimatedCost: 40 },
    imageUrl: NO_IMAGE,
  },
  furniture: {
    warrantyMonths: 24,
    estimatedPrice: 1800,
    maintenanceSchedule: { intervalDays: 365, taskName: 'Deep clean, conditioning and frame check', estimatedCost: 90 },
    imageUrl: IMG.sofaTan,
  },
  fragrance: {
    warrantyMonths: 12,
    estimatedPrice: 200,
    maintenanceSchedule: { intervalDays: 365, taskName: 'Check the seal and store it away from light', estimatedCost: 0 },
    imageUrl: NO_IMAGE,
  },
  apparel: {
    warrantyMonths: 12,
    estimatedPrice: 800,
    maintenanceSchedule: { intervalDays: 365, taskName: 'Clean and check the seams', estimatedCost: 40 },
    imageUrl: NO_IMAGE,
  },
  collectibles: {
    warrantyMonths: 12,
    estimatedPrice: 1000,
    maintenanceSchedule: { intervalDays: 365, taskName: 'Check the frame and the climate', estimatedCost: 0 },
    imageUrl: NO_IMAGE,
  },
  wine: {
    warrantyMonths: 12,
    estimatedPrice: 80,
    maintenanceSchedule: { intervalDays: 365, taskName: 'Check the cork and the storage temperature', estimatedCost: 0 },
    imageUrl: NO_IMAGE,
  },
  it: {
    warrantyMonths: 36,
    estimatedPrice: 2500,
    maintenanceSchedule: { intervalDays: 365, taskName: 'Firmware, patch and health check', estimatedCost: 150 },
    imageUrl: NO_IMAGE,
  },
  plant: {
    warrantyMonths: 24,
    estimatedPrice: 8000,
    maintenanceSchedule: { intervalDays: 180, taskName: 'Service, lubrication and safety check', estimatedCost: 400 },
    imageUrl: NO_IMAGE,
  },
  trades: {
    warrantyMonths: 24,
    estimatedPrice: 800,
    maintenanceSchedule: { intervalDays: 365, taskName: 'Test, tag and inspect', estimatedCost: 60 },
    imageUrl: NO_IMAGE,
  },
  vehicles: {
    warrantyMonths: 36,
    estimatedPrice: 45000,
    maintenanceSchedule: { intervalDays: 180, taskName: 'Scheduled service', estimatedCost: 450 },
    imageUrl: NO_IMAGE,
  },
  fitout: {
    warrantyMonths: 24,
    estimatedPrice: 900,
    maintenanceSchedule: { intervalDays: 365, taskName: 'Inspect and clean', estimatedCost: 60 },
    imageUrl: NO_IMAGE,
  },
  hospitality: {
    warrantyMonths: 12,
    estimatedPrice: 6000,
    maintenanceSchedule: { intervalDays: 180, taskName: 'Clean, descale and service', estimatedCost: 350 },
    imageUrl: NO_IMAGE,
  },
  retail: {
    warrantyMonths: 24,
    estimatedPrice: 900,
    maintenanceSchedule: { intervalDays: 365, taskName: 'Check and update', estimatedCost: 60 },
    imageUrl: NO_IMAGE,
  },
  studio: {
    warrantyMonths: 12,
    estimatedPrice: 3000,
    maintenanceSchedule: { intervalDays: 365, taskName: 'Clean and calibrate', estimatedCost: 150 },
    imageUrl: NO_IMAGE,
  },
  warehouse: {
    warrantyMonths: 12,
    estimatedPrice: 5000,
    maintenanceSchedule: { intervalDays: 180, taskName: 'Safety inspection', estimatedCost: 300 },
    imageUrl: NO_IMAGE,
  },
  grounds: {
    warrantyMonths: 24,
    estimatedPrice: 1200,
    maintenanceSchedule: { intervalDays: 365, taskName: 'Service and safety check', estimatedCost: 150 },
    imageUrl: NO_IMAGE,
  },
  security: {
    warrantyMonths: 24,
    estimatedPrice: 1500,
    maintenanceSchedule: { intervalDays: 365, taskName: 'System check', estimatedCost: 120 },
    imageUrl: NO_IMAGE,
  },
  facility: {
    warrantyMonths: 24,
    estimatedPrice: 3000,
    maintenanceSchedule: { intervalDays: 180, taskName: 'Filter and coil service', estimatedCost: 250 },
    imageUrl: NO_IMAGE,
  },
  clinical: {
    warrantyMonths: 24,
    estimatedPrice: 6000,
    maintenanceSchedule: { intervalDays: 365, taskName: 'Calibration and safety test', estimatedCost: 350 },
    imageUrl: NO_IMAGE,
  },
  telecom: {
    warrantyMonths: 24,
    estimatedPrice: 600,
    maintenanceSchedule: { intervalDays: 365, taskName: 'Battery and signal check', estimatedCost: 60 },
    imageUrl: NO_IMAGE,
  },
  testing: {
    warrantyMonths: 12,
    estimatedPrice: 2000,
    maintenanceSchedule: { intervalDays: 365, taskName: 'Calibration', estimatedCost: 250 },
    imageUrl: NO_IMAGE,
  },
};
