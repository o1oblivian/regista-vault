import type { SubscriptionTierId } from '@/types/subscription';

import { TIER_ENTITLEMENT, TIER_PRODUCT, matchesProduct } from './entitlements';

/** The message shown when the offering has no package for the tapped plan. */
export const MISSING_PACKAGE_MESSAGE =
  'This plan is not available in the store yet. Please try again later.';

/** RevenueCat's current offering is also published under this id. */
export const DEFAULT_OFFERING_ID = 'default';

/** Residential Solo is the monthly package in that offering. */
export const SOLO_PACKAGE_ID = '$rc_monthly';

/** Google Play product id for Residential Solo, before the `:base-plan` suffix. */
export const SOLO_PRODUCT_ID = 'regista_vault_monthly';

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

/**
 * The package for this plan inside the current offering (or `default` when current is absent).
 * Residential Solo is `$rc_monthly`, whose Play product is `regista_vault_monthly`.
 */
export function packageForTier<T extends StorePackageRef>(
  offerings: Parameters<typeof offeringForPurchase<T>>[0],
  tierId: SubscriptionTierId,
): T | undefined {
  const offering = offeringForPurchase(offerings);
  if (!offering) return undefined;
  if (tierId === 'RESIDENTIAL_SINGLE') {
    return (
      offering.availablePackages.find((candidate) => candidate.identifier === SOLO_PACKAGE_ID) ??
      offering.availablePackages.find((candidate) => candidate.product.identifier.startsWith(SOLO_PRODUCT_ID))
    );
  }
  return offering.availablePackages.find((candidate) => matchesProduct(candidate.product.identifier, tierId));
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
  const wanted =
    tierId === 'RESIDENTIAL_SINGLE'
      ? `Looking for package ${SOLO_PACKAGE_ID} or product ${SOLO_PRODUCT_ID} (entitlement ${entitlement}).`
      : `Looking for product ${TIER_PRODUCT[tierId]} (entitlement ${entitlement}).`;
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
