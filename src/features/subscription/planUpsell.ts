import type { PlanGroup } from '@/types/subscription';

export type SeatUpsellKind = 'partner' | 'crew';

/** Soft sell when someone wants a second seat on a one-seat plan. */
export function seatUpsellCopy(kind: SeatUpsellKind): { title: string; message: string; action: string } {
  if (kind === 'crew') {
    return {
      title: 'Crew seats need Commercial Fleet',
      message:
        'Commercial Solo is one account. Fleet adds unlimited crew accounts on one shared ledger, with live sync between their phones.',
      action: 'See Fleet plans',
    };
  }
  return {
    title: 'Invite a partner with Duo',
    message:
      'Residential Solo is one account. Duo links a second account to the same collection, with live sync between both phones.',
    action: 'See Duo plans',
  };
}

/** Soft sell when someone taps live sync on a plan that does not include it. */
export function liveSyncUpsellCopy(kind: SeatUpsellKind): { title: string; message: string; action: string } {
  if (kind === 'crew') {
    return {
      title: 'Live sync is on Fleet',
      message: 'Commercial Fleet keeps every crew phone on the same ledger as items change. Solo keeps a backup on this phone only.',
      action: 'See Fleet plans',
    };
  }
  return {
    title: 'Live sync is on Duo',
    message: 'Residential Duo keeps both phones on the same collection as items change. Solo keeps a backup on this phone only.',
    action: 'See Duo plans',
  };
}

/** Soft sell for a Commercial setup that skipped the plan and is still on household categories. */
export function commercialPlanUpsellCopy(): { title: string; message: string; action: string } {
  return {
    title: 'Open Commercial categories',
    message:
      'Commercial Solo files every item as Work under business categories and removes the free-item limit. Fleet adds crew seats when you need them.',
    action: 'See Commercial plans',
  };
}

export function seatUpsellKind(commercial: boolean): SeatUpsellKind {
  return commercial ? 'crew' : 'partner';
}

export function upsellGroup(commercial: boolean): PlanGroup {
  return commercial ? 'industrial' : 'residential';
}
