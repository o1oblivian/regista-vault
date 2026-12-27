import { SUBSCRIPTION_TIER_IDS, type SubscriptionTierId } from '@/types/subscription';

const RANK: Readonly<Record<SubscriptionTierId, number>> = {
  RESIDENTIAL_SINGLE: 1,
  RESIDENTIAL_DUO: 2,
  INDUSTRIAL_SOLO: 3,
  INDUSTRIAL_FLEET: 4,
};

/** The strongest known paid plan from a set, or null when none is active. */
export function strongestTierId(
  tiers: readonly (SubscriptionTierId | null | undefined)[]
): SubscriptionTierId | null {
  let best: SubscriptionTierId | null = null;
  for (const tier of tiers) {
    if (!tier) continue;
    if (!best || RANK[tier] > RANK[best]) best = tier;
  }
  return best;
}

export interface BridgedEntitlementInput {
  /** Local/manual/legacy subscriptions plus Supabase/inherited household grants. */
  legacyTierId: SubscriptionTierId | null | undefined;
  /** Read-first RevenueCat shadow. Undefined until the customer info has been read for this account. */
  revenueCatTierId: SubscriptionTierId | null | undefined;
  /** False in Expo Go or a build without a store key. */
  revenueCatAvailable: boolean;
  /** Rollback flag: when true and RevenueCat is available, ignore legacy grants for the quota gate. */
  revenueCatOnly: boolean;
}

/**
 * Non-destructive cutover entitlement. By default this unions the existing Supabase/legacy/manual/household grants
 * with the RevenueCat read-first shadow so active subscribers (especially Residential Duo) are never locked out.
 * When the rollback flag is enabled, the gate trusts RevenueCat only; if RevenueCat is unavailable in that build,
 * it still falls back to legacy grants instead of locking people out.
 */
export function resolveBridgedEntitlement(input: BridgedEntitlementInput): SubscriptionTierId | null | undefined {
  if (input.revenueCatOnly && input.revenueCatAvailable) {
    return input.revenueCatTierId;
  }
  if (!input.revenueCatAvailable) {
    return input.legacyTierId;
  }
  const active = strongestTierId([input.legacyTierId, input.revenueCatTierId]);
  if (active) return active;
  if (input.legacyTierId === undefined || input.revenueCatTierId === undefined) return undefined;
  return null;
}

export function tierRank(tierId: SubscriptionTierId): number {
  return RANK[tierId];
}

export function isPaidTier(tierId: SubscriptionTierId | null | undefined): tierId is SubscriptionTierId {
  return typeof tierId === 'string' && (SUBSCRIPTION_TIER_IDS as readonly string[]).includes(tierId);
}

/**
 * What the local plan record should do after RevenueCat reports `revenueCatTierId`. During the default cutover
 * (`revenueCatOnly` false), an existing legacy/manual/stronger grant is never removed or downgraded. Only the
 * rollback flag lets RevenueCat revoke a local grant.
 */
export function planLocalTierSync(input: {
  currentTierId: SubscriptionTierId | null;
  revenueCatTierId: SubscriptionTierId | null;
  revenueCatOnly: boolean;
}): { keepCurrent: boolean; tierId: SubscriptionTierId | null } {
  if (!input.revenueCatTierId) {
    if (input.currentTierId && !input.revenueCatOnly) return { keepCurrent: true, tierId: input.currentTierId };
    return { keepCurrent: false, tierId: null };
  }
  if (input.revenueCatOnly || !input.currentTierId) {
    return { keepCurrent: false, tierId: input.revenueCatTierId };
  }
  const strongest = strongestTierId([input.currentTierId, input.revenueCatTierId]) ?? input.revenueCatTierId;
  return {
    keepCurrent: strongest === input.currentTierId && input.currentTierId !== input.revenueCatTierId,
    tierId: strongest,
  };
}
