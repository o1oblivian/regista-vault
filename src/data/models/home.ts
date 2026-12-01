import type { MaintenanceSchedule, ModelSpec } from '../modelCatalog';
import { MODEL_IMAGES as IMG } from '../modelImages';

const FRIDGE_FILTER: MaintenanceSchedule = { intervalDays: 180, taskName: 'Water filter replacement and coil clean', estimatedCost: 60 };
const MICROWAVE_CLEAN: MaintenanceSchedule = { intervalDays: 365, taskName: 'Interior clean and door seal check', estimatedCost: 0 };
const BLENDER_CHECK: MaintenanceSchedule = { intervalDays: 365, taskName: 'Blade and seal inspection', estimatedCost: 30 };
const KETTLE_DESCALE: MaintenanceSchedule = { intervalDays: 90, taskName: 'Descale', estimatedCost: 0 };
const AIR_FRYER_CLEAN: MaintenanceSchedule = { intervalDays: 180, taskName: 'Deep clean and element check', estimatedCost: 0 };
const WASHER_CARE: MaintenanceSchedule = { intervalDays: 90, taskName: 'Drum clean and filter check', estimatedCost: 0 };
const SPEAKER_CHECK: MaintenanceSchedule = { intervalDays: 365, taskName: 'Firmware update and driver check', estimatedCost: 0 };
const SOFA_CARE: MaintenanceSchedule = { intervalDays: 365, taskName: 'Deep clean and conditioning', estimatedCost: 90 };
const CHAIR_CHECK: MaintenanceSchedule = { intervalDays: 365, taskName: 'Mechanism and caster check', estimatedCost: 0 };

/**
 * Everyday home items: fridges, microwaves, blenders and the like, speakers, and furniture. Prices are typical
 * Australian street prices and an estimate, not a quote. Photos show the kind of product, not the exact model.
 */
export const HOME_MODELS: readonly ModelSpec[] = [
  { id: 'samsung-family-hub-rf65a977fsr', brand: 'Samsung', modelName: 'Family Hub French Door Fridge', category: 'appliances', defaultRefNumber: 'RF65A977FSR', estimatedPrice: 4999, warrantyMonths: 24, maintenanceSchedule: FRIDGE_FILTER, imageUrl: IMG.fridgeKitchen },
  { id: 'fisher-paykel-rf610aduxd6', brand: 'Fisher & Paykel', modelName: 'ActiveSmart Fridge Freezer', category: 'appliances', defaultRefNumber: 'RF610ADUX6', estimatedPrice: 3299, warrantyMonths: 24, maintenanceSchedule: FRIDGE_FILTER, imageUrl: IMG.fridgeKitchen },
  { id: 'fisher-paykel-wh8060p3', brand: 'Fisher & Paykel', modelName: '8kg Front Loader Washing Machine', category: 'appliances', defaultRefNumber: 'WH8060P3', estimatedPrice: 1499, warrantyMonths: 24, maintenanceSchedule: WASHER_CARE, imageUrl: IMG.washer },
  { id: 'panasonic-nn-st67', brand: 'Panasonic', modelName: 'Inverter Microwave Oven', category: 'appliances', defaultRefNumber: 'NN-ST67', estimatedPrice: 349, warrantyMonths: 24, maintenanceSchedule: MICROWAVE_CLEAN, imageUrl: IMG.fridgeKitchen },
  { id: 'breville-combi-wave-3-in-1', brand: 'Breville', modelName: 'Combi Wave 3 in 1 Microwave', category: 'appliances', defaultRefNumber: 'BMO650', estimatedPrice: 499, warrantyMonths: 24, maintenanceSchedule: MICROWAVE_CLEAN, imageUrl: IMG.fridgeKitchen },
  { id: 'breville-super-q-bbl920', brand: 'Breville', modelName: 'the Super Q Blender', category: 'appliances', defaultRefNumber: 'BBL920', estimatedPrice: 499, warrantyMonths: 24, maintenanceSchedule: BLENDER_CHECK, imageUrl: IMG.standMixer },
  { id: 'nutribullet-pro-900', brand: 'NutriBullet', modelName: 'Pro 900 Series Blender', category: 'appliances', defaultRefNumber: 'NB907', estimatedPrice: 149, warrantyMonths: 12, maintenanceSchedule: BLENDER_CHECK, imageUrl: IMG.standMixer },
  { id: 'ninja-foodi-af400', brand: 'Ninja', modelName: 'Foodi MAX Dual Zone Air Fryer', category: 'appliances', defaultRefNumber: 'AF400', estimatedPrice: 329, warrantyMonths: 12, maintenanceSchedule: AIR_FRYER_CLEAN, imageUrl: IMG.fridgeKitchen },
  { id: 'smeg-klf03', brand: 'Smeg', modelName: '50s Retro Style Kettle', category: 'appliances', defaultRefNumber: 'KLF03', estimatedPrice: 199, warrantyMonths: 24, maintenanceSchedule: KETTLE_DESCALE, imageUrl: IMG.espresso },

  { id: 'sonos-era-300', brand: 'Sonos', modelName: 'Era 300 Speaker', category: 'audio', defaultRefNumber: 'E30G1', estimatedPrice: 749, warrantyMonths: 12, maintenanceSchedule: SPEAKER_CHECK, imageUrl: IMG.speakerSmart },
  { id: 'apple-homepod-2', brand: 'Apple', modelName: 'HomePod (2nd generation)', category: 'audio', defaultRefNumber: 'A2825', estimatedPrice: 479, warrantyMonths: 12, maintenanceSchedule: SPEAKER_CHECK, imageUrl: IMG.speakerSmart },
  { id: 'bose-soundlink-max', brand: 'Bose', modelName: 'SoundLink Max Speaker', category: 'audio', defaultRefNumber: 'SoundLink Max', estimatedPrice: 649, warrantyMonths: 12, maintenanceSchedule: SPEAKER_CHECK, imageUrl: IMG.speakerPortable },
  { id: 'jbl-flip-6', brand: 'JBL', modelName: 'Flip 6 Speaker', category: 'audio', defaultRefNumber: 'Flip 6', estimatedPrice: 179, warrantyMonths: 12, maintenanceSchedule: SPEAKER_CHECK, imageUrl: IMG.speakerPortable },
  { id: 'marshall-stanmore-iii', brand: 'Marshall', modelName: 'Stanmore III Speaker', category: 'audio', defaultRefNumber: 'Stanmore III', estimatedPrice: 599, warrantyMonths: 24, maintenanceSchedule: SPEAKER_CHECK, imageUrl: IMG.speakerBookshelf },
  { id: 'samsung-hw-q990d', brand: 'Samsung', modelName: 'HW-Q990D Soundbar', category: 'audio', defaultRefNumber: 'HW-Q990D', estimatedPrice: 1999, warrantyMonths: 12, maintenanceSchedule: SPEAKER_CHECK, imageUrl: IMG.speakerBookshelf },

  { id: 'ikea-kivik-3-seat-sofa', brand: 'IKEA', modelName: 'KIVIK 3-Seat Sofa', category: 'furniture', defaultRefNumber: 'KIVIK', estimatedPrice: 1199, warrantyMonths: 24, maintenanceSchedule: SOFA_CARE, imageUrl: IMG.sofaGrey },
  { id: 'hay-mags-soft-2-5-seater', brand: 'HAY', modelName: 'Mags Soft 2.5 Seater Sofa', category: 'furniture', defaultRefNumber: 'Mags 2.5', estimatedPrice: 4800, warrantyMonths: 24, maintenanceSchedule: SOFA_CARE, imageUrl: IMG.sofaGreen },
  { id: 'eames-lounge-chair-ottoman', brand: 'Herman Miller', modelName: 'Eames Lounge Chair and Ottoman', category: 'furniture', defaultRefNumber: 'Eames Lounge', estimatedPrice: 9500, warrantyMonths: 144, maintenanceSchedule: SOFA_CARE, imageUrl: IMG.armchair },
  { id: 'herman-miller-aeron', brand: 'Herman Miller', modelName: 'Aeron Chair', category: 'furniture', defaultRefNumber: 'Aeron', estimatedPrice: 2200, warrantyMonths: 144, maintenanceSchedule: CHAIR_CHECK, imageUrl: IMG.armchair },
];
