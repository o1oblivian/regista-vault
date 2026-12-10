import { formatTierAmount, findTier, tiersForGroup } from '@/services/subscriptionService';
import { UNLIMITED_SCREENS, type SubscriptionTierId } from '@/types/subscription';

/** One status line for a partner or technician. The seat count is the same one Household uses. */
export function linkedPlanStatus(seatLine: string): string {
  return `Shared via Owner · ${seatLine}`;
}

/** Who pays. A linked account cannot buy or end the plan, so the page does not offer either. */
export function linkedPlanPays(): string {
  return 'The owner pays for this plan.';
}

/** One line for the lock and the record. The privacy policy is behind it. */
export const PLAN_DEVICE_LINE = 'Vault lock and your records stay on this phone.';

/** Biometric unlock stays on the device. Shown beside the lock line on the read-only comparison. */
export const PLAN_BIOMETRIC_NOTE = 'Face or fingerprint never leaves this phone.';

/** What happens after the owner removes this account from the household or crew. */
export function linkedPlanNotice(): string {
  return 'If the owner unlinks this account, this email chooses its own plan.';
}

/** The benefits that belong to this plan. The lock and the privacy policy are a separate line. */
export function planIncludes(tierId: SubscriptionTierId): readonly string[] {
  switch (tierId) {
    case 'RESIDENTIAL_DUO':
      return ['2 linked accounts on one ledger', 'Shared warranty and service alerts', 'Shared proof of purchase'];
    case 'RESIDENTIAL_SINGLE':
      return ['1 account on this ledger', 'Warranty alerts and proof of purchase', 'Offline vault on this device'];
    case 'INDUSTRIAL_SOLO':
      return ['1 account on the commercial ledger', 'Business categories and the records pack', 'Service logs for the business'];
    case 'INDUSTRIAL_FLEET':
      return ['Crew accounts on one commercial ledger', 'Business categories and the records pack', 'Shared service logs'];
  }
}

export interface PlanChange {
  kind: 'tier';
  tierId: SubscriptionTierId;
  title: string;
  subtitle: string;
}

/** Seat and category scope for the read-only comparison. */
export function planScope(tierId: SubscriptionTierId): string {
  switch (tierId) {
    case 'RESIDENTIAL_SINGLE':
      return '1 account · household categories';
    case 'RESIDENTIAL_DUO':
      return '2 accounts on one ledger · household categories';
    case 'INDUSTRIAL_SOLO':
      return '1 account · commercial categories';
    case 'INDUSTRIAL_FLEET':
      return 'Unlimited technician seats · one fleet ledger · commercial categories';
  }
}

/**
 * Informational tag on the read-only comparison. The plan this account pays for is Current.
 * A plan inherited from the owner is Included. Neither tag is a control.
 */
export function planBrowseStatus(
  tierId: SubscriptionTierId,
  activeId: SubscriptionTierId | null,
  inheritedId: SubscriptionTierId | null,
): 'Current' | 'Included' | null {
  if (inheritedId === tierId) return 'Included';
  if (activeId === tierId) return 'Current';
  return null;
}

/**
 * One line for a plan the account could move to. Commercial Solo and Fleet are each their own row.
 * `priceTag` is the live figure with its currency code. Without it, the built-in catalog figure is used.
 */
export function tierChangeLine(tierId: SubscriptionTierId, priceTag?: string): { title: string; subtitle: string } {
  const tier = findTier(tierId);
  const catalog = formatTierAmount(tier.priceAud);
  const price = priceTag ?? catalog;
  if (tierId === 'RESIDENTIAL_SINGLE') {
    return { title: tier.name, subtitle: `${price} · 1 account, this ledger only` };
  }
  if (tierId === 'RESIDENTIAL_DUO') {
    return { title: tier.name, subtitle: `${price} · 2 accounts on one ledger` };
  }
  if (tierId === 'INDUSTRIAL_SOLO') {
    return {
      title: tier.name,
      subtitle: `${priceTag ?? `${catalog} / mo`} · 1 account, commercial categories & business asset tracking`,
    };
  }
  return {
    title: tier.name,
    subtitle: `${priceTag ?? `${catalog} / mo`} · unlimited technician seats on one shared fleet ledger, commercial categories & work logs`,
  };
}

/** Every other plan, as its own row. The current plan is left out. Commercial is not folded into one drawer. */
export function planChanges(currentId: SubscriptionTierId, priceTag?: (tierId: SubscriptionTierId) => string): PlanChange[] {
  return tiersForGroup('residential')
    .concat(tiersForGroup('industrial'))
    .filter((tier) => tier.id !== currentId)
    .map((tier) => ({ kind: 'tier' as const, tierId: tier.id, ...tierChangeLine(tier.id, priceTag?.(tier.id)) }));
}

/** "2 of 2 accounts linked" once the household is known. Until then, the plan's own account count. */
export function linkedAccountLine(input: { planMax: number; memberCount: number | null; householdMax: number | null }): string {
  const unlimited = input.planMax === UNLIMITED_SCREENS || (input.householdMax != null && input.householdMax >= 100);
  if (input.memberCount == null) {
    if (unlimited) return 'Unlimited accounts';
    const count = Math.max(1, input.planMax);
    return `${count} ${count === 1 ? 'account' : 'accounts'}`;
  }
  if (unlimited) return input.memberCount === 1 ? '1 account linked' : `${input.memberCount} accounts linked`;
  const max = input.householdMax != null && input.householdMax > 0 ? input.householdMax : Math.max(1, input.planMax);
  return `${input.memberCount} of ${max} ${max === 1 ? 'account' : 'accounts'} linked`;
}

/** True when another account is on this plan. Unknown households on a shared plan are treated as linked. */
export function planHasLinkedAccount(members: readonly { role: string }[] | null, planMax: number): boolean {
  if (members) return members.some((member) => member.role !== 'owner');
  return planMax !== 1;
}

/** The sentence before a plan change. A linked account hears that it loses this plan. */
export function changePlanWarning(currentName: string, linked: boolean, differentLedger: boolean): string {
  if (differentLedger && linked) {
    return `This replaces ${currentName}. Commercial and Residential use different categories. The linked account loses this plan. Items stay.`;
  }
  if (differentLedger) return `This replaces ${currentName}. The categories change with the plan. Items stay.`;
  if (linked) return `This replaces ${currentName}. The linked account loses this plan. Items stay.`;
  return `This replaces ${currentName}. Items stay.`;
}

/** The sentence above End plan. */
export function endPlanWarning(linked: boolean): string {
  return linked ? 'The linked account loses this plan. Items stay.' : 'This removes the plan from this account. Items stay.';
}
