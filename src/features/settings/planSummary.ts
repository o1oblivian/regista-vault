import { CREW_LABELS, tradeLabel, type CrewSize } from '@/features/account/businessProfile';
import type { SubscriptionTierId } from '@/types/subscription';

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

export interface HouseholdSeat {
  role: string;
  planType: string;
  planTier: string;
  maxLinked: number;
}

/**
 * The paid tier a partner or technician inherits from the household owner. Owners buy their own plan, and a
 * household still on the default residential seat has nothing to inherit. A duo seat count counts even when the
 * stored tier name has not caught up.
 */
export function inheritedTierId(input: HouseholdSeat): SubscriptionTierId | null {
  if (input.role !== 'partner' && input.role !== 'technician') return null;
  if (input.planType === 'industrial') {
    if (input.planTier === 'fleet' || input.maxLinked > 2) return 'INDUSTRIAL_FLEET';
    if (input.planTier === 'solo' || input.planTier === 'duo') return 'INDUSTRIAL_SOLO';
    return null;
  }
  if (input.planTier === 'duo' || input.maxLinked === 2) return 'RESIDENTIAL_DUO';
  return null;
}

/** The plan row a partner or technician sees for the tier they inherit. */
export function inheritedPlanRow(input: HouseholdSeat): { title: string; subtitle: string } | null {
  const tierId = inheritedTierId(input);
  if (!tierId) return null;
  const commercial = tierId !== 'RESIDENTIAL_DUO';
  const name = tierId === 'INDUSTRIAL_FLEET' ? 'Commercial Fleet' : commercial ? 'Commercial Solo' : 'Residential Duo';
  const scope = commercial ? 'Business categories and the records pack.' : 'Household categories.';
  return {
    title: `${name} · Shared via Owner`,
    subtitle: `Included in household plan · ${scope}`,
  };
}
