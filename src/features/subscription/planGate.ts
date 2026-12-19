import { STARTER_ITEM_LIMIT } from '@/domain/subscription/tiers';

export type PlanGate = 'checking' | 'needed' | 'open';

/**
 * Quiet notice on the add form once this many free items are already saved. Still under the hard limit, so saving
 * works; the line only says a plan will be needed soon.
 */
export const STARTER_SOFT_NUDGE_AT = 10;

export interface PlanGateInput {
  authStatus: 'loading' | 'signedOut' | 'signedIn';
  /** The active plan: undefined while it loads, null when there is none. A signed-out phone has no plan. */
  plan: unknown;
  /** False in a build where no plan can be bought or recorded, so asking for one would lock people out. */
  canChoose: boolean;
  /** Live items in the vault, samples and the Bin left out: undefined while that loads. */
  itemCount: number | undefined;
}

/**
 * Whether saving another item has to wait for a plan. Looking around, editing, exporting and the dossier for items
 * already saved never need a plan.
 *
 * The allowance is the vault on screen: live items, with samples and the Bin left out. Fewer than
 * `STARTER_ITEM_LIMIT` of those, or a count that is not a real number, and saving is open. At that count the next
 * save (the 7th when the limit is 6) is "needed", unless a plan is active. Filling the form in is never blocked;
 * only saving it is. The warning is the same decision, so it cannot appear when the vault is under the limit.
 */
export function allowanceReached(itemCount: number | undefined): boolean {
  return typeof itemCount === 'number' && Number.isFinite(itemCount) && itemCount >= STARTER_ITEM_LIMIT;
}

/** True when the vault is filling the free allowance and a quiet plan nudge is worth showing. */
export function approachingAllowance(itemCount: number | undefined): boolean {
  return (
    typeof itemCount === 'number' &&
    Number.isFinite(itemCount) &&
    itemCount >= STARTER_SOFT_NUDGE_AT &&
    itemCount < STARTER_ITEM_LIMIT
  );
}

export function planGate({ authStatus, plan, canChoose, itemCount }: PlanGateInput): PlanGate {
  if (authStatus === 'loading') return 'checking';
  if (!canChoose) return 'open';
  if (plan === undefined || itemCount === undefined) return 'checking';
  if (plan !== null) return 'open';
  return allowanceReached(itemCount) ? 'needed' : 'open';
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

/** What needs the plan: saving a form, or bringing an item back from the Bin. */
export type PlanNeededFor = 'save' | 'restore';

/**
 * What the person is told when saving needs a plan. A plan belongs to an account, so a phone with nobody signed in
 * is sent to make one first. Either way the form stays as it is, so nothing typed is lost. A restore from the Bin
 * is the same limit, said in its own words: the item simply stays in the Bin.
 */
export function planNeededCopy(signedIn: boolean, purpose: PlanNeededFor = 'save'): PlanNeededCopy {
  if (purpose === 'restore') {
    return {
      title: signedIn ? 'Choose a plan to restore this item' : 'Create a free account to restore this item',
      message: `The ${STARTER_ITEM_LIMIT} free items on this phone are used, and a restored item counts as one. ${
        signedIn ? 'Choose a plan' : 'A plan belongs to an account, so create a free account, then choose a plan'
      } to restore it. It stays in the Bin until you do, and nothing you have saved is lost.`,
      action: signedIn ? 'Choose a plan' : 'Create free account',
    };
  }
  if (signedIn) {
    return {
      title: 'Choose a plan to save this item',
      message: `The ${STARTER_ITEM_LIMIT} free items on this phone are used, counting everyone who saves items here. Choose a plan to save this one. What you filled in stays on screen, and everything you have already saved stays yours.`,
      action: 'Choose a plan',
    };
  }
  return {
    title: 'Create a free account to save this item',
    message: `The ${STARTER_ITEM_LIMIT} free items on this phone are used. A plan belongs to an account, so create a free account, then choose a plan. What you filled in stays on screen, and everything you have already saved stays yours.`,
    action: 'Create free account',
  };
}

/** The line above the form once the free items are used, so the limit is known before the form is filled in. */
export const PLAN_NEEDED_NOTICE = `The ${STARTER_ITEM_LIMIT} free items on this phone are used. You can fill this one in, but saving it needs a plan.`;

/** Quiet line while free items are running down, before saving is blocked. */
export function planApproachingNotice(itemCount: number): string {
  const left = starterItemsLeft(itemCount);
  if (left === 1) {
    return `One free item left of ${STARTER_ITEM_LIMIT}. A plan removes the limit when you need the next one.`;
  }
  return `${left} free items left of ${STARTER_ITEM_LIMIT}. A plan removes the limit when you need more.`;
}

/** Commercial setup without a Commercial plan: household categories until they choose one. */
export const COMMERCIAL_PLAN_NOTICE =
  'You set up for Commercial. A Commercial plan opens business categories by default and removes the item limit.';
