import { ENV } from './env';

/**
 * Cutover flags for the RevenueCat migration. Both are compile-time EXPO_PUBLIC_* values so a build can roll back
 * without removing legacy entitlement records or the custom plan screen.
 */
export const FEATURE_FLAGS = {
  /** True only when the build explicitly opts into the RevenueCat-only quota gate. */
  revenueCatOnlyQuotaGate: ENV.revenueCatOnlyQuotaGate,
  /** Hosted paywall UI is on unless the build explicitly disables it. */
  hostedPaywall: ENV.hostedPaywall,
} as const;

export function revenueCatOnlyQuotaGateEnabled(): boolean {
  return FEATURE_FLAGS.revenueCatOnlyQuotaGate;
}

export function hostedPaywallEnabled(): boolean {
  return FEATURE_FLAGS.hostedPaywall;
}
