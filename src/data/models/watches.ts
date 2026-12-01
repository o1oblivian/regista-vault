import type { MaintenanceSchedule, ModelSpec } from '../modelCatalog';
import { MODEL_IMAGES as IMG } from '../modelImages';

const DIVER_CHECK: MaintenanceSchedule = { intervalDays: 730, taskName: 'Water-resistance test', estimatedCost: 150 };
const MOVEMENT_SERVICE: MaintenanceSchedule = { intervalDays: 1825, taskName: 'Movement service', estimatedCost: 1100 };
const LUXURY_SERVICE: MaintenanceSchedule = { intervalDays: 2190, taskName: 'Full movement service', estimatedCost: 1800 };

export const WATCH_MODELS: readonly ModelSpec[] = [
  { id: 'rolex-submariner-126610ln', brand: 'Rolex', modelName: 'Submariner Date', category: 'watches', defaultRefNumber: '126610LN', estimatedPrice: 17500, warrantyMonths: 60, maintenanceSchedule: DIVER_CHECK, imageUrl: IMG.rolexSport },
  { id: 'rolex-gmt-master-ii-126710blnr', brand: 'Rolex', modelName: 'GMT-Master II', category: 'watches', defaultRefNumber: '126710BLNR', estimatedPrice: 21000, warrantyMonths: 60, maintenanceSchedule: MOVEMENT_SERVICE, imageUrl: IMG.diverBlue },
  { id: 'rolex-daytona-126500ln', brand: 'Rolex', modelName: 'Cosmograph Daytona', category: 'watches', defaultRefNumber: '126500LN', estimatedPrice: 33000, warrantyMonths: 60, maintenanceSchedule: MOVEMENT_SERVICE, imageUrl: IMG.dressDark },
  { id: 'rolex-datejust-41-126334', brand: 'Rolex', modelName: 'Datejust 41', category: 'watches', defaultRefNumber: '126334', estimatedPrice: 16500, warrantyMonths: 60, maintenanceSchedule: MOVEMENT_SERVICE, imageUrl: IMG.dressDark },
  { id: 'omega-speedmaster-moonwatch', brand: 'Omega', modelName: 'Speedmaster Professional', category: 'watches', defaultRefNumber: '310.30.42.50.01.001', estimatedPrice: 9300, warrantyMonths: 60, maintenanceSchedule: MOVEMENT_SERVICE, imageUrl: IMG.diverBlack },
  { id: 'omega-seamaster-300m-210', brand: 'Omega', modelName: 'Seamaster Diver 300M', category: 'watches', defaultRefNumber: '210.30.42.20.01.001', estimatedPrice: 8900, warrantyMonths: 60, maintenanceSchedule: DIVER_CHECK, imageUrl: IMG.diverBlue },
  { id: 'grand-seiko-snowflake-sbga211', brand: 'Grand Seiko', modelName: 'Snowflake', category: 'watches', defaultRefNumber: 'SBGA211', estimatedPrice: 9800, warrantyMonths: 36, maintenanceSchedule: MOVEMENT_SERVICE, imageUrl: IMG.dressDark },
  { id: 'tudor-black-bay-58', brand: 'Tudor', modelName: 'Black Bay 58', category: 'watches', defaultRefNumber: 'M79030N-0001', estimatedPrice: 5600, warrantyMonths: 60, maintenanceSchedule: DIVER_CHECK, imageUrl: IMG.diverBlack },
  { id: 'cartier-santos-wssa0018', brand: 'Cartier', modelName: 'Santos de Cartier', category: 'watches', defaultRefNumber: 'WSSA0018', estimatedPrice: 11800, warrantyMonths: 24, maintenanceSchedule: MOVEMENT_SERVICE, imageUrl: IMG.dressDark },
  { id: 'audemars-piguet-royal-oak-15500st', brand: 'Audemars Piguet', modelName: 'Royal Oak Selfwinding', category: 'watches', defaultRefNumber: '15500ST.OO.1220ST.01', estimatedPrice: 62000, warrantyMonths: 24, maintenanceSchedule: LUXURY_SERVICE, imageUrl: IMG.diverBlue },
  { id: 'patek-philippe-nautilus-5711', brand: 'Patek Philippe', modelName: 'Nautilus', category: 'watches', defaultRefNumber: '5711/1A-010', estimatedPrice: 150000, warrantyMonths: 24, maintenanceSchedule: LUXURY_SERVICE, imageUrl: IMG.diverBlue },
  { id: 'seiko-prospex-spb143', brand: 'Seiko', modelName: 'Prospex Diver 62MAS', category: 'watches', defaultRefNumber: 'SPB143', estimatedPrice: 1800, warrantyMonths: 36, maintenanceSchedule: DIVER_CHECK, imageUrl: IMG.diverBlack },
];
