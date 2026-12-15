import { STARTER_ITEM_LIMIT } from '@/domain/subscription/tiers';

export type PlanGate = 'checking' | 'needed' | 'open';

export interface PlanGateInput {
  authStatus: 'loading' | 'signedOut' | 'signedIn';
  /** The active plan: undefined while it loads, null when there is none. A signed-out phone has no plan. */
  plan: unknown;
  /** False in a build where no plan can be bought or recorded, so asking for one would lock people out. */
  canChoose: boolean;
  /** Items saved on this phone, samples left out: undefined while that loads. */
  itemCount: number | undefined;
}

/**
 * Whether saving another item has to wait for a plan. Looking around, editing, exporting and the dossier for items
 * already saved never need a plan.
 *
 * The allowance belongs to the phone, not to who is signed in: the count is every item saved on it, so signing
 * out, or signing in with another address, never opens a second allowance. With fewer than `STARTER_ITEM_LIMIT`
 * items, saving is open. At that count the next save (the 7th when the limit is 6) is "needed", unless a plan is
 * active. Filling the form in is never blocked; only saving it is.
 */
export function planGate({ authStatus, plan, canChoose, itemCount }: PlanGateInput): PlanGate {
  if (authStatus === 'loading') return 'checking';
  if (!canChoose) return 'open';
  if (plan === undefined || itemCount === undefined) return 'checking';
  if (plan !== null) return 'open';
  return itemCount < STARTER_ITEM_LIMIT ? 'open' : 'needed';
}

/** Free items left with no plan; 0 once used. */
export function starterItemsLeft(itemCount: number): number {
  return Math.max(0, STARTER_ITEM_LIMIT - itemCount);
}

/**
 * How many more items a bulk add, such as a spreadsheet import, may save: all of them with a plan or where the
 * limit does not apply, otherwise only what is left of the free items. One form save is one item; this is the same
 * rule for many, so an import is no way round the limit.
 */
export function itemRoom({ hasPlan, limitApplies, itemCount }: { hasPlan: boolean; limitApplies: boolean; itemCount: number }): number {
  return hasPlan || !limitApplies ? Number.POSITIVE_INFINITY : starterItemsLeft(itemCount);
}

export interface PlanNeededCopy {
  title: string;
  message: string;
  /** The button that goes on. */
  action: string;
}

/**
 * What the person is told when saving needs a plan. A plan belongs to an account, so a phone with nobody signed in
 * is sent to make one first. Either way the form stays as it is, so nothing typed is lost.
 */
export function planNeededCopy(signedIn: boolean): PlanNeededCopy {
  if (signedIn) {
    return {
      title: 'Choose a plan to save this item',
      message: `You have used your ${STARTER_ITEM_LIMIT} free items. Choose a plan to save this one. What you filled in stays on screen, and everything you have already saved stays yours.`,
      action: 'Choose a plan',
    };
  }
  return {
    title: 'Create a free account to save this item',
    message: `You have used your ${STARTER_ITEM_LIMIT} free items. A plan belongs to an account, so create a free account, then choose a plan. What you filled in stays on screen, and everything you have already saved stays yours.`,
    action: 'Create free account',
  };
}

/** The line above the form once the free items are used, so the limit is known before the form is filled in. */
export const PLAN_NEEDED_NOTICE = `You have used your ${STARTER_ITEM_LIMIT} free items. You can fill this one in, but saving it needs a plan.`;
