import { createListeners } from '@/lib/listeners';
import type { Subscription } from '@/types/subscription';

/**
 * The plan just committed from a purchase, restore, or store update. Screens read this in the same turn,
 * so the 6-item gate, the Plans card, and Settings do not wait on a reload or the database listener.
 */
export interface PublishedPlan {
  ownerId: string;
  plan: Subscription | null;
}

let published: PublishedPlan | null = null;
const changes = createListeners();

export function getPublishedPlan(): PublishedPlan | null {
  return published;
}

export const subscribePublishedPlan = changes.subscribe;

/** Replaces what every mounted screen treats as this account's active plan. */
export function publishPlan(ownerId: string, plan: Subscription | null): void {
  published = { ownerId, plan };
  changes.notify();
}
