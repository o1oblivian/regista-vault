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

/** How long a typed trade may be. Known ids are shorter than this. */
export const COMMERCIAL_TRADE_MAX = 80;

function normaliseTradeText(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

/**
 * The value stored in `commercial_trade`: a known trade id, or the owner's own words.
 * Shorter than two characters, or longer than the field allows, is dropped.
 */
export function parseCommercialTrade(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const text = normaliseTradeText(value);
  if (text.length < 2 || text.length > COMMERCIAL_TRADE_MAX) return null;
  return parseBusinessTrade(text) ?? text;
}

/** The id the rest of the app stores. A typed trade is remembered as Other. */
export function preferenceTradeFor(trade: string): BusinessTrade {
  return parseBusinessTrade(trade) ?? 'other';
}

/** The words shown for a saved trade. A known id uses its label; a typed trade is shown as entered. */
export function tradeLabel(trade: string): string {
  const known = parseBusinessTrade(trade);
  return known ? TRADE_LABELS[known] : trade;
}

/**
 * What Continue may carry on from the trade step.
 * A predefined chip is used as-is. Other needs at least two characters of text, and that text is what gets saved.
 */
export function tradeForContinue(chip: BusinessTrade | null, custom: string): string | null {
  if (chip === null) return null;
  if (chip === 'other') return parseCommercialTrade(custom);
  return chip;
}

export function parseCrewSize(value: unknown): CrewSize | null {
  return CREW_SIZES.find((size) => size === value) ?? null;
}

/** The commercial plan that matches how many people will use it. */
export function planForCrew(crew: CrewSize): SubscriptionTierId {
  return crew === 'individual' ? 'INDUSTRIAL_SOLO' : 'INDUSTRIAL_FLEET';
}
