import { inheritedPlanRow, inheritedTierId, type HouseholdSeat } from '@/features/settings/planSummary';
import type { SubscriptionTierId } from '@/types/subscription';

/** Highest first, so a crew seat covers the account even when they also belong to a smaller household. */
const RANK: Record<SubscriptionTierId, number> = {
  RESIDENTIAL_SINGLE: 0,
  RESIDENTIAL_DUO: 1,
  INDUSTRIAL_SOLO: 2,
  INDUSTRIAL_FLEET: 3,
};

export interface LinkedSeat extends HouseholdSeat {
  workspaceId: string;
}

/** The paid tier this account inherits by being a partner or technician. Their own owner seat does not count. */
export function coveringTierId(seats: readonly HouseholdSeat[]): SubscriptionTierId | null {
  let best: SubscriptionTierId | null = null;
  for (const seat of seats) {
    const tierId = inheritedTierId(seat);
    if (!tierId) continue;
    if (!best || RANK[tierId] > RANK[best]) best = tierId;
  }
  return best;
}

/** The Settings row for that inherited tier, or null when this account has to choose its own plan. */
export function coveringPlanRow(seats: readonly HouseholdSeat[]): { title: string; subtitle: string } | null {
  const tierId = coveringTierId(seats);
  if (!tierId) return null;
  const seat = seats.find((candidate) => inheritedTierId(candidate) === tierId);
  return seat ? inheritedPlanRow(seat) : null;
}

/** True when this account already belongs to a household, so it does not redeem another invite code. */
export function hasHouseholdMembership(seats: readonly { role: string }[]): boolean {
  return seats.length > 0;
}

/**
 * The household a partner or technician should see and sync. Their own owner workspace is the personal default
 * and is ignored while a linked seat exists. A paid crew seat wins over a smaller household.
 */
export function sharedHouseholdId(seats: readonly LinkedSeat[]): string | null {
  const guests = seats.filter((seat) => seat.role === 'partner' || seat.role === 'technician');
  if (guests.length === 0) return null;
  let best = guests[0];
  let bestRank = -1;
  for (const seat of guests) {
    const tierId = inheritedTierId(seat);
    const rank = tierId ? RANK[tierId] : -1;
    if (rank > bestRank) {
      best = seat;
      bestRank = rank;
    }
  }
  return best.workspaceId;
}

/**
 * The tier that decides item limits and the ledger. A household the account joined as a partner or technician
 * wins over a plan saved only on this phone. Undefined while either side is still loading, so the paywall does
 * not flash before the household plan is known.
 */
export function entitlementForAccount(input: {
  localTierId: SubscriptionTierId | null | undefined;
  householdTierId: SubscriptionTierId | null | undefined;
}): SubscriptionTierId | null | undefined {
  if (input.householdTierId) return input.householdTierId;
  if (input.localTierId) return input.localTierId;
  if (input.householdTierId === undefined || input.localTierId === undefined) return undefined;
  return null;
}
