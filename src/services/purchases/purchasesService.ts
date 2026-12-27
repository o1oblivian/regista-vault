import { isRunningInExpoGo } from 'expo';
import type { SQLiteDatabase } from 'expo-sqlite';
import { Platform } from 'react-native';

import { ENV } from '@/config/env';
import { revenueCatOnlyQuotaGateEnabled } from '@/config/featureFlags';
import { setAccountType } from '@/db/repositories/preferences';
import { deactivateSubscriptions, activateSubscription, getActiveSubscription } from '@/db/repositories/subscriptions';
import { ledgerForTier } from '@/domain/account/accountType';
import { SUBSCRIPTION_TIERS, findTier } from '@/domain/subscription/tiers';
import { publishPlan } from '@/features/subscription/planRefresh';
import { addMonthsIso, todayIso } from '@/lib/dates';
import { errorMessage } from '@/lib/errorMessage';
import { optionalModule } from '@/lib/optionalModule';
import { withTimeout } from '@/lib/withTimeout';
import type { SubscriptionTierId } from '@/types/subscription';

import { entitlementForTier, isoDay, tierFromActiveEntitlements } from './entitlements';
import { planLocalTierSync } from './entitlementBridge';
import { MISSING_PACKAGE_MESSAGE, describeOfferings, offeringForPurchase, packageForTier } from './offeringLookup';
import { customerInfoFromPurchase, isPurchaseCancelled } from './purchaseResult';
import { clearRevenueCatShadow, publishRevenueCatTier } from './revenueCatShadow';
import { auditPricing, storePricesFrom, type StorePrices } from './storePricing';

type PurchasesModule = typeof import('react-native-purchases');
export type CustomerInfo = Awaited<ReturnType<PurchasesModule['default']['getCustomerInfo']>>;
type Offerings = Awaited<ReturnType<PurchasesModule['default']['getOfferings']>>;
export type CurrentOffering = NonNullable<Offerings['current']>;

// Native-backed and absent from Expo Go, so it is loaded lazily: without it the Plans screen simply says
// purchases are unavailable and the rest of the app is untouched.
const getModule = optionalModule(
  () => require('react-native-purchases') as PurchasesModule
);

export type PurchaseResult =
  | { ok: true; customerInfo: CustomerInfo }
  | { ok: false; message: string; cancelled?: boolean };

function apiKey(): string | undefined {
  return Platform.OS === 'ios' ? ENV.revenueCatIosKey : Platform.OS === 'android' ? ENV.revenueCatAndroidKey : undefined;
}

/**
 * True when a RevenueCat key is set for this platform, the native module is in the running build, and RevenueCat
 * actually started with that key. A key it rejects (Expo Go, or a store key outside a store build) counts as not
 * available, so the screens say so up front instead of failing at the buy button.
 */
export function purchasesAvailable(): boolean {
  return apiKey() !== undefined && getModule() !== null && configurePurchases();
}

let configured = false;
/** Set once starting fails, so a rejected key is tried (and logged) once rather than on every screen. */
let startFailed = false;

/** Starts RevenueCat once. Safe to call repeatedly. Returns whether purchases can be used. */
export function configurePurchases(): boolean {
  // Expo Go has no Play Store or App Store billing. Calling configure with a store key makes the
  // SDK log "Invalid API key" and paint a red error over the app, so it is never started here.
  if (isRunningInExpoGo()) return false;
  const key = apiKey();
  const module = getModule();
  if (!key || !module || startFailed) return false;
  if (!configured) {
    try {
      module.default.configure({ apiKey: key });
      configured = true;
    } catch (error) {
      startFailed = true;
      console.warn('Could not start purchases', error);
      return false;
    }
  }
  return true;
}

/** Ties purchases to the signed-in account (or back to anonymous), so a plan follows the person across phones. */
export async function identifyPurchaser(userId: string | null): Promise<void> {
  if (!configurePurchases()) return;
  const purchases = getModule()?.default;
  try {
    if (userId) await purchases?.logIn(userId);
    else {
      clearRevenueCatShadow();
      if (!(await purchases?.isAnonymous())) await purchases?.logOut();
    }
  } catch (error) {
    console.warn('Could not update the purchaser', error);
  }
}

function fail(error: unknown): PurchaseResult {
  const cancelled = isPurchaseCancelled(error);
  return {
    ok: false,
    cancelled,
    message: cancelled ? '' : errorMessage(error),
  };
}

/**
 * Buys `tierId` with `purchasePackage`. The returned customer info is the purchase callback itself
 * (`purchasePackage` and `purchaseStoreProduct` share that shape) and is what `syncSubscription` commits.
 * A missing package is a failed lookup: nothing is bought and no local plan is written.
 */
export async function purchaseTier(tierId: SubscriptionTierId): Promise<PurchaseResult> {
  if (!configurePurchases()) return { ok: false, message: 'Purchases are not available in this build.' };
  const purchases = getModule()?.default;
  if (!purchases) return { ok: false, message: 'Purchases are not available in this build.' };
  try {
    const offerings = await purchases.getOfferings();
    const pack = packageForTier(offerings, tierId);
    if (!pack) {
      if (__DEV__) console.warn(describeOfferings(offerings, tierId));
      return { ok: false, message: MISSING_PACKAGE_MESSAGE };
    }
    const purchased = await purchases.purchasePackage(pack);
    return { ok: true, customerInfo: customerInfoFromPurchase(purchased) };
  } catch (error) {
    return fail(error);
  }
}

/**
 * What the store charges for each plan, read from RevenueCat's offering. Null when purchases are not available or
 * the store could not be reached, so callers fall back to the built-in figures. In a dev build, a plan whose store
 * price or period disagrees with the built-in table is logged.
 */
export async function fetchStorePrices(): Promise<StorePrices | null> {
  if (!configurePurchases()) return null;
  try {
    const offerings = await withTimeout(() => getModule()!.default.getOfferings(), 'getOfferings', 10_000);
    const prices = storePricesFrom(offerings as Parameters<typeof storePricesFrom>[0]);
    if (__DEV__) {
      const drift = auditPricing(SUBSCRIPTION_TIERS, prices);
      if (drift.length > 0) console.warn('Plan prices differ from the store:', JSON.stringify(drift));
    }
    return prices;
  } catch (error) {
    console.warn('Could not read store prices', error);
    return null;
  }
}

/**
 * Reads the customer info again from RevenueCat after a purchase or restore, so the local plan is written from the
 * store's latest answer rather than only the callback payload. Null when purchases are unavailable or the read fails.
 */
export async function refreshCustomerInfo(): Promise<CustomerInfo | null> {
  if (!configurePurchases()) return null;
  try {
    return await withTimeout(() => getModule()!.default.getCustomerInfo(), 'getCustomerInfo', 10_000);
  } catch (error) {
    console.warn('Could not refresh the customer info', error);
    return null;
  }
}

/** RevenueCat's current offering (or `default` when there is no current one). Null when unavailable or unreachable. */
export async function fetchCurrentOffering(): Promise<CurrentOffering | null> {
  if (!configurePurchases()) return null;
  try {
    const offerings = await withTimeout(() => getModule()!.default.getOfferings(), 'getOfferings', 10_000);
    const offering = offeringForPurchase(offerings);
    return offering ? (offering as CurrentOffering) : null;
  } catch (error) {
    console.warn('Could not read the current offering', error);
    return null;
  }
}

export async function restorePurchases(): Promise<PurchaseResult> {
  if (!configurePurchases()) return { ok: false, message: 'Purchases are not available in this build.' };
  const purchases = getModule()?.default;
  if (!purchases) return { ok: false, message: 'Purchases are not available in this build.' };
  try {
    const customerInfo = await purchases.restorePurchases();
    return { ok: true, customerInfo };
  } catch (error) {
    return fail(error);
  }
}

/** Opens the store's own page for changing or cancelling a plan. */
export async function manageSubscription(): Promise<void> {
  if (configurePurchases()) await getModule()?.default.showManageSubscriptions();
}

/**
 * Non-destructive migration sync: RevenueCat's active tier updates the shadow and upgrades the local record, but
 * legacy/manual/household grants are never deactivated or downgraded unless the RevenueCat-only rollback flag is on.
 */
export async function syncSubscription(db: SQLiteDatabase, ownerId: string, info?: CustomerInfo): Promise<void> {
  if (ownerId === '') return;
  // A purchase or restore already has the customer info. Only ask the store again when it was not handed in.
  const customer = info ?? (configurePurchases() ? await getModule()?.default.getCustomerInfo() : undefined);
  if (!customer) return;

  const active = customer.entitlements.active;
  const tierId = tierFromActiveEntitlements(active);
  const revenueCatOnly = revenueCatOnlyQuotaGateEnabled();
  publishRevenueCatTier(ownerId, tierId);
  const current = await getActiveSubscription(db, ownerId);
  const next = planLocalTierSync({
    currentTierId: current?.tierId ?? null,
    revenueCatTierId: tierId,
    revenueCatOnly,
  });

  if (next.keepCurrent && current) {
    // Keep existing legacy/manual/household grant records intact during the cutover.
    publishPlan(ownerId, current);
    return;
  }
  if (!next.tierId) {
    if (current) await deactivateSubscriptions(db, ownerId);
    await setAccountType(db, 'personal');
    publishPlan(ownerId, await getActiveSubscription(db, ownerId));
    return;
  }

  const effectiveTierId = next.tierId;
  const entitlement = entitlementForTier(active, effectiveTierId) ?? entitlementForTier(active, tierId ?? effectiveTierId);
  const today = todayIso();
  const startedAt = isoDay(entitlement?.latestPurchaseDate, today);
  const renewsAt = isoDay(entitlement?.expirationDate, addMonthsIso(today, 1));
  await setAccountType(db, ledgerForTier(effectiveTierId));
  if (!(current?.tierId === effectiveTierId && current.renewsAt === renewsAt)) {
    const tier = findTier(effectiveTierId);
    await activateSubscription(db, {
      ownerId,
      tierId: effectiveTierId,
      name: tier.name,
      priceAud: tier.priceAud,
      maxScreens: tier.maxScreens,
      startedAt,
      renewsAt,
    });
  }

  publishPlan(ownerId, await getActiveSubscription(db, ownerId));
}

/**
 * Subscribes `listener` to plan changes the purchase call itself does not finish: a transaction that completes
 * after the sheet closes, a renewal, or a refund. The listener receives the new customer info. Returns the unsubscribe.
 */
export function onCustomerInfoChange(listener: (info: CustomerInfo) => void): () => void {
  if (!configurePurchases()) return () => undefined;
  const purchases = getModule()?.default;
  purchases?.addCustomerInfoUpdateListener(listener);
  return () => {
    purchases?.removeCustomerInfoUpdateListener(listener);
  };
}
