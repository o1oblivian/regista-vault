import type { MaintenanceSchedule, ModelSpec } from '../modelCatalog';
import { MODEL_IMAGES as IMG } from '../modelImages';

const OIL_CHANGE: MaintenanceSchedule = { intervalDays: 180, taskName: 'Oil change', estimatedCost: 45 };
const CHAIN_SERVICE: MaintenanceSchedule = { intervalDays: 90, taskName: 'Chain sharpen and air filter', estimatedCost: 40 };
const TOOL_SERVICE: MaintenanceSchedule = { intervalDays: 365, taskName: 'Brush and lubrication check', estimatedCost: 80 };
const BLADE_SERVICE: MaintenanceSchedule = { intervalDays: 365, taskName: 'Blade and guide rail service', estimatedCost: 120 };

export const TOOL_MODELS: readonly ModelSpec[] = [
  { id: 'bosch-gsr-18v-55', brand: 'Bosch', modelName: 'Professional GSR 18V-55 Drill Driver', searchTerms: 'cordless power tool', category: 'machinery', defaultRefNumber: 'GSR 18V-55', estimatedPrice: 249, warrantyMonths: 36, maintenanceSchedule: TOOL_SERVICE, imageUrl: IMG.drillBlue },
  { id: 'honda-eu1000i', brand: 'Honda', modelName: 'EU1000i Inverter Generator', category: 'machinery', defaultRefNumber: 'EU1000i', estimatedPrice: 1700, warrantyMonths: 36, maintenanceSchedule: OIL_CHANGE, imageUrl: IMG.drillWorkbench },
  { id: 'honda-eu2200i', brand: 'Honda', modelName: 'EU2200i Inverter Generator', category: 'machinery', defaultRefNumber: 'EU2200i', estimatedPrice: 2400, warrantyMonths: 36, maintenanceSchedule: OIL_CHANGE, imageUrl: IMG.drillWorkbench },
  { id: 'honda-eu3200i', brand: 'Honda', modelName: 'EU3200i Inverter Generator', category: 'machinery', defaultRefNumber: 'EU3200i', estimatedPrice: 3600, warrantyMonths: 36, maintenanceSchedule: OIL_CHANGE, imageUrl: IMG.drillWorkbench },
  { id: 'honda-eu7000is', brand: 'Honda', modelName: 'EU7000iS Inverter Generator', category: 'machinery', defaultRefNumber: 'EU7000iS', estimatedPrice: 8200, warrantyMonths: 36, maintenanceSchedule: OIL_CHANGE, imageUrl: IMG.drillWorkbench },
  { id: 'dewalt-dcs781b', brand: 'DeWalt', modelName: 'FlexVolt 12" Sliding Miter Saw', category: 'machinery', defaultRefNumber: 'DCS781B', estimatedPrice: 899, warrantyMonths: 36, maintenanceSchedule: BLADE_SERVICE, imageUrl: IMG.drillWorkbench },
  { id: 'milwaukee-m18-fuel-2904-20', brand: 'Milwaukee', modelName: 'M18 FUEL Hammer Drill', category: 'machinery', defaultRefNumber: '2904-20', estimatedPrice: 329, warrantyMonths: 60, maintenanceSchedule: TOOL_SERVICE, imageUrl: IMG.drillBlue },
  { id: 'makita-xfd131', brand: 'Makita', modelName: '18V LXT Brushless Drill Driver', searchTerms: 'cordless power tool', category: 'machinery', defaultRefNumber: 'XFD131', estimatedPrice: 289, warrantyMonths: 36, maintenanceSchedule: TOOL_SERVICE, imageUrl: IMG.drillBlue },
  { id: 'festool-ts-55-req', brand: 'Festool', modelName: 'TS 55 REQ Plunge-Cut Saw', category: 'machinery', defaultRefNumber: 'TS 55 REQ', estimatedPrice: 1050, warrantyMonths: 36, maintenanceSchedule: BLADE_SERVICE, imageUrl: IMG.drillWorkbench },
  { id: 'stihl-ms-261', brand: 'Stihl', modelName: 'MS 261 Chainsaw', category: 'machinery', defaultRefNumber: 'MS 261', estimatedPrice: 1250, warrantyMonths: 24, maintenanceSchedule: CHAIN_SERVICE, imageUrl: IMG.drillWorkbench },
  { id: 'hilti-te-6-a22', brand: 'Hilti', modelName: 'TE 6-A22 Cordless Rotary Hammer', category: 'machinery', defaultRefNumber: 'TE 6-A22', estimatedPrice: 1500, warrantyMonths: 24, maintenanceSchedule: TOOL_SERVICE, imageUrl: IMG.drillBlue },
];
