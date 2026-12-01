import type { SQLiteDatabase } from 'expo-sqlite';
import { Platform } from 'react-native';

import { ENV } from '@/config/env';
import { deactivateSubscriptions, activateSubscription, getActiveSubscription } from '@/db/repositories/subscriptions';
import { addMonthsIso, todayIso } from '@/lib/dates';
import { optionalModule } from '@/lib/optionalModule';
import { findTier } from '@/services/subscriptionService';
import type { SubscriptionTierId } from '@/types/subscription';

import { TIER_ENTITLEMENT, activeTierFromEntitlements, isoDay, matchesProduct } from './entitlements';

type PurchasesModule = typeof import('react-native-purchases');
type CustomerInfo = Awaited<ReturnType<PurchasesModule['default']['getCustomerInfo']>>;

// Native-backed and absent from Expo Go, so it is loaded lazily: without it the Plans screen simply says
// purchases are unavailable and the rest of the app is untouched.
const getModule = optionalModule(
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  () => require('react-native-purchases') as PurchasesModule
);

export type PurchaseResult = { ok: true } | { ok: false; message: string; cancelled?: boolean };

function apiKey(): string | undefined {
  return Platform.OS === 'ios' ? ENV.revenueCatIosKey : Platform.OS === 'android' ? ENV.revenueCatAndroidKey : undefined;
}

/** True when a RevenueCat key is set for this platform and the native module is in the running build. */
export function purchasesAvailable(): boolean {
  return apiKey() !== undefined && getModule() !== null;
}

let configured = false;

/** Starts RevenueCat once. Safe to call repeatedly. Returns whether purchases can be used. */
export function configurePurchases(): boolean {
  const key = apiKey();
  const module = getModule();
  if (!key || !module) return false;
  if (!configured) {
    try {
      module.default.configure({ apiKey: key });
      configured = true;
    } catch (error) {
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
    else if (!(await purchases?.isAnonymous())) await purchases?.logOut();
  } catch (error) {
    console.warn('Could not update the purchaser', error);
  }
}

function fail(error: unknown): PurchaseResult {
  const cancelled = (error as { userCancelled?: boolean } | null)?.userCancelled === true;
  return {
    ok: false,
    cancelled,
    message: cancelled ? '' : error instanceof Error ? error.message : String(error),
  };
}

/** Buys `tierId` from the store. The local record is updated afterwards by `syncSubscription`. */
export async function purchaseTier(tierId: SubscriptionTierId): Promise<PurchaseResult> {
  if (!configurePurchases()) return { ok: false, message: 'Purchases are not available in this build.' };
  const purchases = getModule()?.default;
  try {
    const offerings = await purchases?.getOfferings();
    const pack = offerings?.current?.availablePackages.find((candidate) =>
      matchesProduct(candidate.product.identifier, tierId)
    );
    if (!pack) return { ok: false, message: 'This plan is not available in the store yet. Please try again later.' };
    await purchases?.purchasePackage(pack);
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}

export async function restorePurchases(): Promise<PurchaseResult> {
  if (!configurePurchases()) return { ok: false, message: 'Purchases are not available in this build.' };
  try {
    await getModule()?.default.restorePurchases();
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}

/** Opens the store's own page for changing or cancelling a plan. */
export async function manageSubscription(): Promise<void> {
  if (configurePurchases()) await getModule()?.default.showManageSubscriptions();
}

/**
 * Makes the local plan record match what the store says. The store is the truth: a plan bought elsewhere shows
 * up, and one that lapsed or was refunded goes away.
 */
export async function syncSubscription(db: SQLiteDatabase, info?: CustomerInfo): Promise<void> {
  if (!configurePurchases()) return;
  const purchases = getModule()?.default;
  const customer = info ?? (await purchases?.getCustomerInfo());
  if (!customer) return;

  const active = customer.entitlements.active;
  const tierId = activeTierFromEntitlements(Object.keys(active));
  const current = await getActiveSubscription(db);

  if (!tierId) {
    if (current) await deactivateSubscriptions(db);
    return;
  }

  const entitlement = active[TIER_ENTITLEMENT[tierId]];
  const today = todayIso();
  const startedAt = isoDay(entitlement?.latestPurchaseDate, today);
  const renewsAt = isoDay(entitlement?.expirationDate, addMonthsIso(today, 1));
  if (current?.tierId === tierId && current.renewsAt === renewsAt) return;

  const tier = findTier(tierId);
  await activateSubscription(db, {
    tierId,
    name: tier.name,
    priceAud: tier.priceAud,
    maxScreens: tier.maxScreens,
    startedAt,
    renewsAt,
  });
}

/** Subscribes `listener` to plan changes made outside the app (renewals, refunds). Returns the unsubscribe. */
export function onCustomerInfoChange(listener: (info: CustomerInfo) => void): () => void {
  if (!configurePurchases()) return () => undefined;
  const purchases = getModule()?.default;
  purchases?.addCustomerInfoUpdateListener(listener);
  return () => {
    purchases?.removeCustomerInfoUpdateListener(listener);
  };
}
