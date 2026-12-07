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
  RESIDENTIAL_SINGLE: 'regista_vault_monthly',
  RESIDENTIAL_DUO: 'regista_vault_residential_duo',
  INDUSTRIAL_SOLO: 'regista_vault_industrial_solo',
  INDUSTRIAL_FLEET: 'regista_vault_industrial_fleet',
};

/** Highest first: if someone somehow holds two plans, the bigger one wins. */
const RANKED: readonly SubscriptionTierId[] = [...SUBSCRIPTION_TIER_IDS].reverse();

type EntitlementInfo = { productIdentifier: string };
type ActiveMap = Readonly<Record<string, EntitlementInfo>>;

/** Google lists subscriptions as `product:base-plan`; Apple uses the bare product id. */
function bareProductId(storeProductId: string): string {
  return storeProductId.split(':')[0];
}

function tierForEntitlement(entitlementId: string): SubscriptionTierId | undefined {
  return (Object.keys(TIER_ENTITLEMENT) as SubscriptionTierId[]).find((tier) => TIER_ENTITLEMENT[tier] === entitlementId);
}

function tierForProduct(productId: string): SubscriptionTierId | undefined {
  const bare = bareProductId(productId);
  return (Object.keys(TIER_PRODUCT) as SubscriptionTierId[]).find((tier) => TIER_PRODUCT[tier] === bare);
}

/** `customerInfo` or the `entitlements.active` map already taken off it. */
function activeEntitlements(
  source: ActiveMap | { entitlements: { active: ActiveMap } } | null | undefined,
): ActiveMap | null {
  if (!source) return null;
  const nested = (source as { entitlements?: { active?: ActiveMap } }).entitlements;
  // A `customerInfo` has `entitlements.active`; an entitlement literally keyed `entitlements` has a productIdentifier.
  if (nested && typeof nested === 'object' && nested.active && typeof nested.active === 'object') return nested.active;
  return source as ActiveMap;
}

/**
 * Keys and product ids that count as `entitlementId`: the id itself, the mapped entitlement for its tier,
 * and that tier's store product.
 */
function aliasesFor(entitlementId: string): string[] {
  const aliases = new Set<string>([entitlementId, bareProductId(entitlementId)]);
  const tier =
    tierForEntitlement(entitlementId) ??
    tierForProduct(entitlementId) ??
    ((SUBSCRIPTION_TIER_IDS as readonly string[]).includes(entitlementId) ? (entitlementId as SubscriptionTierId) : undefined);
  if (tier) {
    aliases.add(TIER_ENTITLEMENT[tier]);
    aliases.add(TIER_PRODUCT[tier]);
  }
  return [...aliases];
}

/**
 * True when `entitlementId` is a key in `customerInfo.entitlements.active`, or an active entitlement's
 * product matches that id or its mapped tier product. A Google `product:base-plan` id matches the product.
 */
export function hasActiveEntitlement(
  customerInfoOrActive: ActiveMap | { entitlements: { active: ActiveMap } } | null | undefined,
  entitlementId: string,
): boolean {
  const active = activeEntitlements(customerInfoOrActive);
  if (!active || entitlementId.length === 0) return false;
  if (Object.prototype.hasOwnProperty.call(active, entitlementId)) return true;
  const aliases = aliasesFor(entitlementId);
  return Object.entries(active).some(
    ([key, info]) => aliases.includes(key) || aliases.includes(bareProductId(info.productIdentifier)),
  );
}

/** The plan an account holds, given the entitlement names that are currently active, or null for none. */
export function activeTierFromEntitlements(activeEntitlements: readonly string[]): SubscriptionTierId | null {
  return RANKED.find((tier) => activeEntitlements.includes(TIER_ENTITLEMENT[tier])) ?? null;
}

/**
 * The store record for `tierId`. Accepts that plan's entitlement key, or any active entitlement whose
 * product is that plan's store product (`product:base-plan` included).
 */
export function entitlementForTier<T extends EntitlementInfo>(
  active: Readonly<Record<string, T>>,
  tierId: SubscriptionTierId,
): T | undefined {
  const named = active[TIER_ENTITLEMENT[tierId]];
  if (named) return named;
  return Object.values(active).find((info) => matchesProduct(info.productIdentifier, tierId));
}

/**
 * The plan the store currently grants after a purchase or restore. A plan counts when its entitlement
 * key is active, or an active entitlement's product is that plan's store product.
 */
export function tierFromActiveEntitlements(active: ActiveMap): SubscriptionTierId | null {
  return RANKED.find((tier) => hasActiveEntitlement(active, TIER_ENTITLEMENT[tier])) ?? null;
}

/** Google lists subscriptions as `product:base-plan`; Apple uses the bare product id. */
export function matchesProduct(storeProductId: string, tier: SubscriptionTierId): boolean {
  return bareProductId(storeProductId) === TIER_PRODUCT[tier];
}

/** `2026-11-24T03:00:00Z` becomes `2026-11-24`. */
export function isoDay(timestamp: string | null | undefined, fallback: string): string {
  return timestamp && /^\d{4}-\d{2}-\d{2}/.test(timestamp) ? timestamp.slice(0, 10) : fallback;
}
