import type { MaintenanceSchedule, ModelSpec } from '../modelCatalog';
import { MODEL_IMAGES as IMG } from '../modelImages';

const DESCALE: MaintenanceSchedule = { intervalDays: 90, taskName: 'Group head descaling', estimatedCost: 25 };
const FILTER_WASH: MaintenanceSchedule = { intervalDays: 90, taskName: 'Filter wash and brush clean', estimatedCost: 25 };
const WATER_FILTER: MaintenanceSchedule = { intervalDays: 180, taskName: 'Water filter replacement', estimatedCost: 60 };
const DRUM_CLEAN: MaintenanceSchedule = { intervalDays: 90, taskName: 'Drum clean and filter check', estimatedCost: 0 };
const GEAR_GREASE: MaintenanceSchedule = { intervalDays: 730, taskName: 'Gearbox regreasing', estimatedCost: 150 };
const SEAL_CHECK: MaintenanceSchedule = { intervalDays: 365, taskName: 'Blade and seal inspection', estimatedCost: 30 };
const CLEAN_CYCLE: MaintenanceSchedule = { intervalDays: 90, taskName: 'Cleaning and descaling cycle', estimatedCost: 30 };
const ROBOT_PARTS: MaintenanceSchedule = { intervalDays: 180, taskName: 'Brush and filter replacement', estimatedCost: 60 };

export const APPLIANCE_MODELS: readonly ModelSpec[] = [
  { id: 'breville-barista-touch-impress', brand: 'Breville', modelName: 'Barista Touch Impress', category: 'appliances', defaultRefNumber: 'BES881', estimatedPrice: 1899, warrantyMonths: 24, maintenanceSchedule: DESCALE, imageUrl: IMG.espresso },
  { id: 'breville-oracle-touch-bes990', brand: 'Breville', modelName: 'Oracle Touch', category: 'appliances', defaultRefNumber: 'BES990', estimatedPrice: 2999, warrantyMonths: 24, maintenanceSchedule: DESCALE, imageUrl: IMG.espresso },
  { id: 'delonghi-la-specialista-maestro', brand: "De'Longhi", modelName: 'La Specialista Maestro', category: 'appliances', defaultRefNumber: 'EC9665M', estimatedPrice: 1299, warrantyMonths: 24, maintenanceSchedule: DESCALE, imageUrl: IMG.espresso },
  { id: 'miele-cm6360-milkperfection', brand: 'Miele', modelName: 'CM6360 MilkPerfection', category: 'appliances', defaultRefNumber: 'CM6360', estimatedPrice: 2799, warrantyMonths: 24, maintenanceSchedule: DESCALE, imageUrl: IMG.espresso },
  { id: 'dyson-v15-detect-sv47', brand: 'Dyson', modelName: 'V15 Detect Absolute', searchTerms: 'cordless vacuum cleaner', category: 'appliances', defaultRefNumber: 'SV47', estimatedPrice: 1299, warrantyMonths: 24, maintenanceSchedule: FILTER_WASH, imageUrl: IMG.robotVacuum },
  { id: 'bosch-she53b75uc', brand: 'Bosch', modelName: '300 Series Dishwasher', category: 'appliances', defaultRefNumber: 'SHE53B75UC', estimatedPrice: 1200, warrantyMonths: 24, maintenanceSchedule: { intervalDays: 180, taskName: 'Clean the filter and spray arms', estimatedCost: 0 }, imageUrl: '' },
  { id: 'roborock-s8-pro-ultra', brand: 'Roborock', modelName: 'S8 Pro Ultra', category: 'appliances', defaultRefNumber: 'S8 Pro Ultra', estimatedPrice: 2199, warrantyMonths: 24, maintenanceSchedule: ROBOT_PARTS, imageUrl: IMG.robotVacuum },
  { id: 'lg-instaview-lrfvs3006s', brand: 'LG', modelName: 'InstaView Door-in-Door Refrigerator', category: 'appliances', defaultRefNumber: 'LRFVS3006S', estimatedPrice: 4299, warrantyMonths: 24, maintenanceSchedule: WATER_FILTER, imageUrl: IMG.fridgeKitchen },
  { id: 'lg-washtower-wke100hva', brand: 'LG', modelName: 'WashTower Washer + Dryer', category: 'appliances', defaultRefNumber: 'WKE100HVA', estimatedPrice: 3299, warrantyMonths: 24, maintenanceSchedule: DRUM_CLEAN, imageUrl: IMG.washer },
  { id: 'kitchenaid-artisan-ksm195', brand: 'KitchenAid', modelName: 'Artisan Stand Mixer', category: 'appliances', defaultRefNumber: '5KSM195PS', estimatedPrice: 849, warrantyMonths: 24, maintenanceSchedule: GEAR_GREASE, imageUrl: IMG.standMixer },
  { id: 'vitamix-a3500', brand: 'Vitamix', modelName: 'A3500 Ascent Blender', category: 'appliances', defaultRefNumber: 'A3500', estimatedPrice: 1399, warrantyMonths: 120, maintenanceSchedule: SEAL_CHECK, imageUrl: IMG.standMixer },
  { id: 'la-marzocco-linea-mini', brand: 'La Marzocco', modelName: 'Linea Mini', category: 'appliances', defaultRefNumber: 'Linea Mini', estimatedPrice: 6500, warrantyMonths: 24, maintenanceSchedule: DESCALE, imageUrl: IMG.espresso },
  { id: 'thermomix-tm6', brand: 'Thermomix', modelName: 'TM6', category: 'appliances', defaultRefNumber: 'TM6', estimatedPrice: 2200, warrantyMonths: 24, maintenanceSchedule: SEAL_CHECK, imageUrl: IMG.standMixer },
  { id: 'sub-zero-bi-48s', brand: 'Sub-Zero', modelName: 'Designer Built-In Refrigerator', category: 'appliances', defaultRefNumber: 'BI-48S', estimatedPrice: 22000, warrantyMonths: 24, maintenanceSchedule: WATER_FILTER, imageUrl: IMG.fridgeKitchen },
  { id: 'jura-e8', brand: 'Jura', modelName: 'E8 Automatic Coffee Machine', category: 'appliances', defaultRefNumber: 'E8', estimatedPrice: 2499, warrantyMonths: 24, maintenanceSchedule: CLEAN_CYCLE, imageUrl: IMG.espresso },
];
