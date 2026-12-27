import { useSyncExternalStore } from 'react';

import { createListeners } from '@/lib/listeners';
import type { SubscriptionTierId } from '@/types/subscription';

export interface RevenueCatShadow {
  userId: string;
  tierId: SubscriptionTierId | null;
}

let current: RevenueCatShadow | null = null;
const changes = createListeners();

/**
 * Stores the latest RevenueCat entitlement shadow for the signed-in account, before the local SQLite plan row is
 * rewritten. The quota/entitlement hook reads this first so a restored purchase unlocks immediately, even offline.
 */
export function publishRevenueCatTier(userId: string, tierId: SubscriptionTierId | null): void {
  if (userId === '') return;
  if (current && current.userId === userId && current.tierId === tierId) return;
  current = { userId, tierId };
  changes.notify();
}

export function clearRevenueCatShadow(): void {
  if (!current) return;
  current = null;
  changes.notify();
}

export function getRevenueCatShadow(): RevenueCatShadow | null {
  return current;
}

/** Undefined while this account's RevenueCat customer info has not been read yet; null when confirmed none. */
export function readRevenueCatTier(userId: string): SubscriptionTierId | null | undefined {
  if (userId === '') return null;
  if (!current || current.userId !== userId) return undefined;
  return current.tierId;
}

export function useRevenueCatShadow(): RevenueCatShadow | null {
  return useSyncExternalStore(changes.subscribe, getRevenueCatShadow, getRevenueCatShadow);
}
