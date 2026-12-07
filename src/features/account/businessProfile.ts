import type { SubscriptionTierId } from '@/types/subscription';

/** The trade a commercial plan is for. Stored as an id; the label is what the owner sees. */
export const BUSINESS_TRADES = [
  'electrician',
  'plumber',
  'farmer',
  'builder',
  'workshop',
  'manufacturing',
  'warehouse',
  'shop',
  'hospitality',
  'clinic',
  'studio',
  'other',
] as const;

export type BusinessTrade = (typeof BUSINESS_TRADES)[number];

export const TRADE_LABELS: Record<BusinessTrade, string> = {
  electrician: 'Electrician',
  plumber: 'Plumber',
  farmer: 'Farmer',
  builder: 'Builder',
  workshop: 'Workshop',
  manufacturing: 'Manufacturing',
  warehouse: 'Warehouse',
  shop: 'Shop',
  hospitality: 'Hospitality',
  clinic: 'Clinic',
  studio: 'Studio',
  other: 'Other',
};

/** Who opens Regista for the business. One person fits Solo. Anyone more fits Fleet. */
export const CREW_SIZES = ['individual', 'crew'] as const;

export type CrewSize = (typeof CREW_SIZES)[number];

export const CREW_LABELS: Record<CrewSize, string> = {
  individual: 'Just me',
  crew: 'A bigger crew',
};

export function parseBusinessTrade(value: unknown): BusinessTrade | null {
  return BUSINESS_TRADES.find((trade) => trade === value) ?? null;
}

export function parseCrewSize(value: unknown): CrewSize | null {
  return CREW_SIZES.find((size) => size === value) ?? null;
}

/** The commercial plan that matches how many people will use it. */
export function planForCrew(crew: CrewSize): SubscriptionTierId {
  return crew === 'individual' ? 'INDUSTRIAL_SOLO' : 'INDUSTRIAL_FLEET';
}
