import { SUBSCRIPTION_TIER_IDS, type SubscriptionTierId } from '@/types/subscription';

/**
 * How the four plans are named in RevenueCat and in the stores. Create these exactly (see docs/BACKEND_SETUP.md):
 * one entitlement and one monthly subscription product per plan, all in the one current offering.
 */
export const TIER_ENTITLEMENT: Readonly<Record<SubscriptionTierId, string>> = {
  RESIDENTIAL_SINGLE: 'residential_solo',
  RESIDENTIAL_DUO: 'residential_duo',
  INDUSTRIAL_SOLO: 'industrial_solo',
  INDUSTRIAL_FLEET: 'industrial_fleet',
};

export const TIER_PRODUCT: Readonly<Record<SubscriptionTierId, string>> = {
  // Play product `regista_vault_monthly:monthly-solo`, sold as the `$rc_monthly` package.
  RESIDENTIAL_SINGLE: 'regista_vault_monthly',
  RESIDENTIAL_DUO: 'regista_residential_duo_monthly',
  INDUSTRIAL_SOLO: 'regista_industrial_solo_monthly',
  INDUSTRIAL_FLEET: 'regista_industrial_fleet_monthly',
};

/** Highest first: if someone somehow holds two plans, the bigger one wins. */
const RANKED: readonly SubscriptionTierId[] = [...SUBSCRIPTION_TIER_IDS].reverse();

/** The plan an account holds, given the entitlement names that are currently active, or null for none. */
export function activeTierFromEntitlements(activeEntitlements: readonly string[]): SubscriptionTierId | null {
  return RANKED.find((tier) => activeEntitlements.includes(TIER_ENTITLEMENT[tier])) ?? null;
}

/**
 * The store record for `tierId`. Residential Solo accepts `residential_solo`, or any active entitlement
 * whose product is `regista_vault_monthly`.
 */
export function entitlementForTier<T extends { productIdentifier: string }>(
  active: Readonly<Record<string, T>>,
  tierId: SubscriptionTierId,
): T | undefined {
  const named = active[TIER_ENTITLEMENT[tierId]];
  if (named) return named;
  if (tierId !== 'RESIDENTIAL_SINGLE') return undefined;
  return Object.values(active).find((info) => info.productIdentifier.startsWith(TIER_PRODUCT.RESIDENTIAL_SINGLE));
}

/** The plan the store currently grants. A purchase is real only when one of these entitlements is active. */
export function tierFromActiveEntitlements(
  active: Readonly<Record<string, { productIdentifier: string }>>,
): SubscriptionTierId | null {
  return activeTierFromEntitlements(Object.keys(active)) ?? (entitlementForTier(active, 'RESIDENTIAL_SINGLE') ? 'RESIDENTIAL_SINGLE' : null);
}

/** Google lists subscriptions as `product:base-plan`; Apple uses the bare product id. */
export function matchesProduct(storeProductId: string, tier: SubscriptionTierId): boolean {
  return storeProductId.split(':')[0] === TIER_PRODUCT[tier];
}

/** `2026-11-24T03:00:00Z` becomes `2026-11-24`. */
export function isoDay(timestamp: string | null | undefined, fallback: string): string {
  return timestamp && /^\d{4}-\d{2}-\d{2}/.test(timestamp) ? timestamp.slice(0, 10) : fallback;
}
