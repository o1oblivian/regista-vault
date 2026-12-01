import type { MaintenanceSchedule, ModelSpec } from '../modelCatalog';
import { MODEL_IMAGES as IMG } from '../modelImages';

const LEATHER_CARE: MaintenanceSchedule = { intervalDays: 365, taskName: 'Leather care and hardware check', estimatedCost: 250 };
const CANVAS_CARE: MaintenanceSchedule = { intervalDays: 365, taskName: 'Canvas and trim inspection', estimatedCost: 120 };

export const BAG_MODELS: readonly ModelSpec[] = [
  { id: 'hermes-birkin-25-togo', brand: 'Hermès', modelName: 'Birkin 25 Togo', category: 'bags', defaultRefNumber: 'Birkin 25 Togo', estimatedPrice: 24000, warrantyMonths: 12, maintenanceSchedule: LEATHER_CARE, imageUrl: IMG.handbagBlackStructured },
  { id: 'hermes-kelly-28-epsom', brand: 'Hermès', modelName: 'Kelly 28 Epsom', category: 'bags', defaultRefNumber: 'Kelly 28 Epsom', estimatedPrice: 27000, warrantyMonths: 12, maintenanceSchedule: LEATHER_CARE, imageUrl: IMG.handbagBlackStructured },
  { id: 'hermes-constance-18', brand: 'Hermès', modelName: 'Constance 18', category: 'bags', defaultRefNumber: 'Constance 18', estimatedPrice: 20000, warrantyMonths: 12, maintenanceSchedule: LEATHER_CARE, imageUrl: IMG.handbagBlack },
  { id: 'chanel-classic-flap-medium-a01112', brand: 'Chanel', modelName: 'Classic Flap Medium', category: 'bags', defaultRefNumber: 'A01112', estimatedPrice: 14500, warrantyMonths: 12, maintenanceSchedule: LEATHER_CARE, imageUrl: IMG.handbagBlack },
  { id: 'louis-vuitton-neverfull-mm-m40995', brand: 'Louis Vuitton', modelName: 'Neverfull MM', category: 'bags', defaultRefNumber: 'M40995', estimatedPrice: 2800, warrantyMonths: 12, maintenanceSchedule: CANVAS_CARE, imageUrl: IMG.toteLeather },
  { id: 'louis-vuitton-speedy-30-m41108', brand: 'Louis Vuitton', modelName: 'Speedy 30', category: 'bags', defaultRefNumber: 'M41108', estimatedPrice: 2600, warrantyMonths: 12, maintenanceSchedule: CANVAS_CARE, imageUrl: IMG.toteLeather },
  { id: 'dior-lady-dior-medium-m0565', brand: 'Dior', modelName: 'Lady Dior Medium', category: 'bags', defaultRefNumber: 'M0565', estimatedPrice: 9800, warrantyMonths: 12, maintenanceSchedule: LEATHER_CARE, imageUrl: IMG.handbagBlack },
  { id: 'goyard-saint-louis-pm', brand: 'Goyard', modelName: 'Saint Louis PM', category: 'bags', defaultRefNumber: 'Saint Louis PM', estimatedPrice: 2300, warrantyMonths: 12, maintenanceSchedule: CANVAS_CARE, imageUrl: IMG.toteLeather },
];
