import { useSyncExternalStore } from 'react';

import { useAuth } from '@/features/auth/AuthContext';
import type { HouseholdSeat } from '@/features/settings/planSummary';
import { loadMemberPlans } from '@/services/householdInviteService';
import type { SubscriptionTierId } from '@/types/subscription';

import { coveringTierId, hasHouseholdMembership } from './householdEntitlement';

interface HouseholdEntitlement {
  userId: string;
  tierId: SubscriptionTierId | null;
  hasMembership: boolean;
}

let generation = 0;
let current: HouseholdEntitlement | null = null;
const listeners = new Set<() => void>();

function notify(): void {
  for (const listener of listeners) listener();
}

export function getHouseholdEntitlement(): HouseholdEntitlement | null {
  return current;
}

export function subscribeHouseholdEntitlement(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Replaces the inherited plan from seats this phone already loaded. */
export function publishHouseholdMemberships(userId: string, seats: readonly HouseholdSeat[]): void {
  generation += 1;
  current = { userId, tierId: coveringTierId(seats), hasMembership: hasHouseholdMembership(seats) };
  notify();
}

export function clearHouseholdEntitlement(): void {
  generation += 1;
  current = null;
  notify();
}

/** The inherited tier already loaded for this account, or null when it is unknown or there is none. */
export function readHouseholdTier(userId: string): SubscriptionTierId | null {
  if (!current || current.userId !== userId) return null;
  return current.tierId;
}

/** Loads every household this account belongs to and keeps the paid tier they inherit. */
export async function refreshHouseholdEntitlement(userId: string): Promise<void> {
  const ticket = ++generation;
  try {
    const seats = await loadMemberPlans(userId);
    if (ticket !== generation) return;
    current = { userId, tierId: coveringTierId(seats), hasMembership: hasHouseholdMembership(seats) };
    notify();
  } catch {
    if (ticket !== generation) return;
    if (current?.userId === userId) return;
    current = { userId, tierId: null, hasMembership: false };
    notify();
  }
}

/** Undefined while this account's household plan is still loading, null when they inherit nothing. */
export function useHouseholdTier(): SubscriptionTierId | null | undefined {
  const { status, user } = useAuth();
  const snapshot = useSyncExternalStore(subscribeHouseholdEntitlement, getHouseholdEntitlement, getHouseholdEntitlement);
  if (status !== 'signedIn' || !user) return null;
  if (!snapshot || snapshot.userId !== user.id) return undefined;
  return snapshot.tierId;
}
