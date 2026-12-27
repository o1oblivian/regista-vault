import { CREW_LABELS, tradeLabel, type CrewSize } from '@/domain/account/businessProfile';
import type { SubscriptionTierId } from '@/types/subscription';

export type PlanSummaryTranslator = (key: string, options?: Record<string, string | number>) => string;

/** What the current plan lets the owner keep, in one line. A household plan starts on household categories. */
export function planScope(
  commercial: boolean,
  trade: string | null,
  crew: CrewSize | null,
  translate?: PlanSummaryTranslator
): string {
  if (!commercial) {
    return translate
      ? translate('settings.planScopeResidential')
      : 'Unlimited items. File an item as Work for trade categories.';
  }
  const whoLabel = trade && crew ? `${tradeLabel(trade)} · ${CREW_LABELS[crew]}` : '';
  if (translate) {
    const who = whoLabel ? translate('settings.planScopeWho', { who: whoLabel }) : '';
    return `${who}${translate('settings.planScopeBusiness')}`;
  }
  const who = whoLabel ? `${whoLabel}. ` : '';
  return `${who}Unlimited items, business categories.`;
}

/** The plan row's second line: the plan's status, then what it covers. */
export function planSubtitle(
  status: string | null,
  commercial: boolean,
  trade: string | null,
  crew: CrewSize | null,
  translate?: PlanSummaryTranslator
): string {
  if (status === null) return translate ? translate('settings.planSeeIncludes') : 'See what each plan includes';
  return `${status}\n${planScope(commercial, trade, crew, translate)}`;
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
export function inheritedPlanRow(
  input: HouseholdSeat,
  translate?: PlanSummaryTranslator
): { title: string; subtitle: string } | null {
  const tierId = inheritedTierId(input);
  if (!tierId) return null;
  const commercial = tierId !== 'RESIDENTIAL_DUO';
  const name = tierId === 'INDUSTRIAL_FLEET' ? 'Commercial Fleet' : commercial ? 'Commercial Solo' : 'Residential Duo';
  const scope = planScope(commercial, null, null, translate);
  return {
    title: translate ? translate('settings.planSharedViaOwner', { plan: name }) : `${name} · Shared via Owner`,
    subtitle: translate ? translate('settings.planIncludedHousehold', { scope }) : `Included in household plan · ${scope}`,
  };
}
