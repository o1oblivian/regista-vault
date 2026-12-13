import { GILT, type ThemeScheme } from '@/core/theme';
import type { PlanGroup } from '@/types/subscription';

/** A quiet category color: label and checkmarks, plus the card's top edge. Never a card fill. */
export interface PlanTone {
  label: string;
  edge: string;
  mark: string;
}

export interface IncludedTone {
  label: string;
  fill: string;
  edge: string;
}

const RESIDENTIAL: Record<ThemeScheme, PlanTone> = {
  dark: { label: '#9ED4E6', edge: 'rgba(158, 212, 230, 0.72)', mark: '#9ED4E6' },
  light: { label: '#1A6478', edge: 'rgba(26, 100, 120, 0.55)', mark: '#1A6478' },
};

const INDUSTRIAL: Record<ThemeScheme, PlanTone> = {
  dark: { label: GILT.dark, edge: 'rgba(201, 162, 75, 0.78)', mark: GILT.dark },
  light: { label: GILT.light, edge: 'rgba(138, 106, 34, 0.55)', mark: GILT.light },
};

const INCLUDED: Record<ThemeScheme, IncludedTone> = {
  dark: { label: '#A9D4C8', fill: 'rgba(169, 212, 200, 0.14)', edge: 'rgba(169, 212, 200, 0.45)' },
  light: { label: '#1C5C4E', fill: 'rgba(28, 92, 78, 0.08)', edge: 'rgba(28, 92, 78, 0.35)' },
};

/** Cool sky for Residential, warm gold for Commercial. */
export function planTone(group: PlanGroup, scheme: ThemeScheme): PlanTone {
  return group === 'residential' ? RESIDENTIAL[scheme] : INDUSTRIAL[scheme];
}

/** Muted teal for a plan this account inherits, distinct from a tier they have not bought. */
export function includedTone(scheme: ThemeScheme): IncludedTone {
  return INCLUDED[scheme];
}
