import { CREW_LABELS, tradeLabel, type CrewSize } from '@/features/account/businessProfile';

/** What the current plan lets the owner keep, in one line. Household plans keep household categories only. */
export function planScope(commercial: boolean, trade: string | null, crew: CrewSize | null): string {
  if (!commercial) return 'Household categories.';
  const who = trade && crew ? `${tradeLabel(trade)} · ${CREW_LABELS[crew]}. ` : '';
  return `${who}Business categories and the records pack.`;
}

/** The plan row's second line: the plan's status, then what it covers. */
export function planSubtitle(status: string | null, commercial: boolean, trade: string | null, crew: CrewSize | null): string {
  if (status === null) return 'See what each plan includes. Business categories are on a Commercial plan.';
  return `${status}\n${planScope(commercial, trade, crew)}`;
}
