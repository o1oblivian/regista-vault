import type { MaintenanceSchedule, ModelSpec } from '../modelCatalog';
import { MODEL_IMAGES as IMG } from '../modelImages';

const CAMERA_CLEAN: MaintenanceSchedule = { intervalDays: 180, taskName: 'Sensor cleaning', estimatedCost: 120 };
const BATTERY_CHECK: MaintenanceSchedule = { intervalDays: 365, taskName: 'Battery health check', estimatedCost: 0 };
const FIRMWARE_CHECK: MaintenanceSchedule = { intervalDays: 365, taskName: 'Firmware and calibration check', estimatedCost: 0 };
const EAR_PAD_SWAP: MaintenanceSchedule = { intervalDays: 365, taskName: 'Ear pad and firmware check', estimatedCost: 40 };

export const ELECTRONIC_MODELS: readonly ModelSpec[] = [
  { id: 'samsung-galaxy-s24', brand: 'Samsung', modelName: 'Galaxy S24', searchTerms: 'Android smartphone phone', category: 'electronics', defaultRefNumber: 'SM-S921B', estimatedPrice: 1399, warrantyMonths: 12, maintenanceSchedule: BATTERY_CHECK, imageUrl: IMG.phone },
  { id: 'apple-iphone-16-pro-max', brand: 'Apple', modelName: 'iPhone 16 Pro Max', category: 'electronics', defaultRefNumber: 'A3084', estimatedPrice: 2399, warrantyMonths: 12, maintenanceSchedule: BATTERY_CHECK, imageUrl: IMG.phone },
  { id: 'apple-iphone-16-pro', brand: 'Apple', modelName: 'iPhone 16 Pro', category: 'electronics', defaultRefNumber: 'A3101', estimatedPrice: 1799, warrantyMonths: 12, maintenanceSchedule: BATTERY_CHECK, imageUrl: IMG.phone },
  { id: 'apple-macbook-pro-14-m3-max', brand: 'Apple', modelName: 'MacBook Pro 14" M3 Max', category: 'tech', defaultRefNumber: 'A2992', estimatedPrice: 5000, warrantyMonths: 12, maintenanceSchedule: BATTERY_CHECK, imageUrl: IMG.laptopDark },
  { id: 'apple-macbook-air-13-m3', brand: 'Apple', modelName: 'MacBook Air 13" M3', category: 'tech', defaultRefNumber: 'A3113', estimatedPrice: 1999, warrantyMonths: 12, maintenanceSchedule: BATTERY_CHECK, imageUrl: IMG.laptopLight },
  { id: 'apple-ipad-pro-13-m4', brand: 'Apple', modelName: 'iPad Pro 13" M4', category: 'electronics', defaultRefNumber: 'A2925', estimatedPrice: 2499, warrantyMonths: 12, maintenanceSchedule: BATTERY_CHECK, imageUrl: IMG.laptopLight },
  { id: 'apple-watch-ultra-2', brand: 'Apple', modelName: 'Watch Ultra 2', category: 'electronics', defaultRefNumber: 'A2986', estimatedPrice: 1399, warrantyMonths: 12, maintenanceSchedule: BATTERY_CHECK, imageUrl: IMG.diverBlack },
  { id: 'leica-m11-20200', brand: 'Leica', modelName: 'M11', category: 'cameras', defaultRefNumber: '20200', estimatedPrice: 13500, warrantyMonths: 24, maintenanceSchedule: CAMERA_CLEAN, imageUrl: IMG.filmCamera },
  { id: 'leica-q3-19080', brand: 'Leica', modelName: 'Q3', category: 'cameras', defaultRefNumber: '19080', estimatedPrice: 10500, warrantyMonths: 24, maintenanceSchedule: CAMERA_CLEAN, imageUrl: IMG.filmCamera },
  { id: 'sony-a7-iv-ilce-7m4', brand: 'Sony', modelName: 'Alpha A7 IV', category: 'cameras', defaultRefNumber: 'ILCE-7M4', estimatedPrice: 4300, warrantyMonths: 24, maintenanceSchedule: CAMERA_CLEAN, imageUrl: IMG.mirrorless },
  { id: 'sony-a7r-v-ilce-7rm5', brand: 'Sony', modelName: 'Alpha A7R V', category: 'cameras', defaultRefNumber: 'ILCE-7RM5', estimatedPrice: 6500, warrantyMonths: 24, maintenanceSchedule: CAMERA_CLEAN, imageUrl: IMG.mirrorless },
  { id: 'canon-eos-r5', brand: 'Canon', modelName: 'EOS R5', category: 'cameras', defaultRefNumber: 'EOS R5', estimatedPrice: 6000, warrantyMonths: 24, maintenanceSchedule: CAMERA_CLEAN, imageUrl: IMG.mirrorless },
  { id: 'hasselblad-x2d-100c', brand: 'Hasselblad', modelName: 'X2D 100C', category: 'cameras', defaultRefNumber: 'X2D 100C', estimatedPrice: 12500, warrantyMonths: 24, maintenanceSchedule: CAMERA_CLEAN, imageUrl: IMG.mirrorless },
  { id: 'nikon-z8', brand: 'Nikon', modelName: 'Z8', category: 'cameras', defaultRefNumber: 'Z8', estimatedPrice: 6300, warrantyMonths: 24, maintenanceSchedule: CAMERA_CLEAN, imageUrl: IMG.mirrorless },
  { id: 'fujifilm-x100vi', brand: 'Fujifilm', modelName: 'X100VI', category: 'cameras', defaultRefNumber: 'X100VI', estimatedPrice: 2400, warrantyMonths: 24, maintenanceSchedule: CAMERA_CLEAN, imageUrl: IMG.filmCamera },
  { id: 'sony-wh-1000xm5', brand: 'Sony', modelName: 'WH-1000XM5 Headphones', category: 'audio', defaultRefNumber: 'WH-1000XM5', estimatedPrice: 599, warrantyMonths: 24, maintenanceSchedule: EAR_PAD_SWAP, imageUrl: IMG.headphones },
  { id: 'sony-playstation-5-pro', brand: 'Sony', modelName: 'PlayStation 5 Pro', category: 'gaming', defaultRefNumber: 'CFI-7021', estimatedPrice: 1200, warrantyMonths: 12, maintenanceSchedule: FIRMWARE_CHECK, imageUrl: IMG.console },
  { id: 'lg-c3-oled65c3', brand: 'LG', modelName: 'C3 65" OLED evo', searchTerms: 'television smart TV 4K', category: 'electronics', defaultRefNumber: 'OLED65C3PUA', estimatedPrice: 2799, warrantyMonths: 24, maintenanceSchedule: FIRMWARE_CHECK, imageUrl: IMG.television },
  { id: 'lg-c1-oled55c1', brand: 'LG', modelName: 'C1 55" OLED', searchTerms: 'television smart TV 4K', category: 'electronics', defaultRefNumber: 'OLED55C1PUB', estimatedPrice: 1800, warrantyMonths: 12, maintenanceSchedule: FIRMWARE_CHECK, imageUrl: IMG.television },
];
