import { SUBSCRIPTION_TIER_IDS, type SubscriptionTierId } from '@/types/subscription';

import { TIER_ENTITLEMENT, TIER_PRODUCT, matchesProduct } from './entitlements';

/** The message shown when the offering has no package for the tapped plan. */
export const MISSING_PACKAGE_MESSAGE =
  'This plan is not available in the store yet. Please try again later.';

/** RevenueCat's current offering is also published under this id. */
export const DEFAULT_OFFERING_ID = 'default';

/** The slice of a RevenueCat offering this lookup needs. */
export type StorePackageRef = {
  identifier: string;
  product: { identifier: string };
};

export type StoreOfferingRef = {
  identifier: string;
  availablePackages: readonly StorePackageRef[];
};

export type StoreOfferingsSnapshot = {
  current: StoreOfferingRef | null;
  all: Readonly<Record<string, StoreOfferingRef>>;
};

/** The offering a purchase reads: the current one, or `default` when RevenueCat has no current offering. */
export function offeringForPurchase<T extends StorePackageRef>(
  offerings:
    | {
        current: { identifier: string; availablePackages: readonly T[] } | null;
        all: Readonly<Record<string, { identifier: string; availablePackages: readonly T[] }>>;
      }
    | null
    | undefined,
): { identifier: string; availablePackages: readonly T[] } | null {
  if (!offerings) return null;
  return offerings.current ?? offerings.all[DEFAULT_OFFERING_ID] ?? null;
}

/** The RevenueCat package identifier each plan is expected under, when the package is not matched by product. */
export const TIER_PACKAGE: Readonly<Record<SubscriptionTierId, string>> = {
  RESIDENTIAL_SINGLE: '$rc_monthly',
  RESIDENTIAL_DUO: 'residential_duo',
  INDUSTRIAL_SOLO: 'industrial_solo',
  INDUSTRIAL_FLEET: 'industrial_fleet',
};

/**
 * The package for this plan inside the current offering (or `default` when current is absent).
 * A package matches when its store product id, before any Google `:base-plan` suffix, is the one in
 * `TIER_PRODUCT`, or when its RevenueCat package identifier is the one in `TIER_PACKAGE`. A product match wins
 * over an identifier match, so a package holding a different plan's product is never bought for this plan.
 */
export function packageForTier<T extends StorePackageRef>(
  offerings: Parameters<typeof offeringForPurchase<T>>[0],
  tierId: SubscriptionTierId,
): T | undefined {
  const offering = offeringForPurchase(offerings);
  if (!offering) return undefined;
  const packages = offering.availablePackages;
  const byProduct = packages.find((candidate) => matchesProduct(candidate.product.identifier, tierId));
  if (byProduct) return byProduct;
  const otherTierOwns = (candidate: T) =>
    SUBSCRIPTION_TIER_IDS.some((other) => other !== tierId && matchesProduct(candidate.product.identifier, other));
  return packages.find((candidate) => candidate.identifier === TIER_PACKAGE[tierId] && !otherTierOwns(candidate));
}

/**
 * One line a dev build can log after `getOfferings`. Names the product and entitlement the app asked for,
 * then every offering and store product id RevenueCat actually returned.
 */
export function describeOfferings(
  offerings: StoreOfferingsSnapshot | null | undefined,
  tierId: SubscriptionTierId,
): string {
  const entitlement = TIER_ENTITLEMENT[tierId];
  const wanted = `Looking for product ${TIER_PRODUCT[tierId]} or package ${TIER_PACKAGE[tierId]} (entitlement ${entitlement}).`;
  if (!offerings) return `${wanted} RevenueCat returned no offerings.`;

  const currentId = offerings.current?.identifier ?? '(none)';
  const currentPackages = offerings.current?.availablePackages ?? [];
  const currentList =
    currentPackages.map((pack) => `${pack.identifier}=${pack.product.identifier}`).join(', ') || '(none)';
  const offeringIds = Object.keys(offerings.all);
  const others = offeringIds
    .filter((id) => id !== offerings.current?.identifier)
    .map((id) => {
      const packs = offerings.all[id]?.availablePackages ?? [];
      const listed = packs.map((pack) => `${pack.identifier}=${pack.product.identifier}`).join(', ') || '(none)';
      return `${id}: ${listed}`;
    });

  return [
    wanted,
    `Current offering: ${currentId}.`,
    `Packages: ${currentList}.`,
    `Offering identifiers: ${offeringIds.join(', ') || '(none)'}.`,
    others.length > 0 ? `Other offerings: ${others.join(' | ')}.` : '',
  ]
    .filter((part) => part !== '')
    .join(' ');
}
