import { isSampleId } from '@/domain/assets/sampleItems';

export type PlanGate = 'checking' | 'needed' | 'open';

/**
 * How many items a signed-in account can add before a plan is needed. Everything else (looking around, editing,
 * exporting, the dossier for items already added) never needs a plan. One number, so changing the offer is one line.
 */
export const STARTER_ITEM_LIMIT = 6;

export interface PlanGateInput {
  authStatus: 'loading' | 'signedOut' | 'signedIn';
  /** The signed-in account's active plan: undefined while it loads, null when there is none. */
  plan: unknown;
  /** False in a build where no plan can be bought or recorded, so asking for one would lock people out. */
  canChoose: boolean;
  /** Items already in the vault: undefined while it loads. */
  itemCount: number | undefined;
}

/**
 * Whether adding an item has to wait for a plan.
 *
 * Only a signed-in account is asked: a plan belongs to an account, so a phone with nobody signed in has no way to
 * buy one and keeps working as before. A signed-in account with no plan can add while it has fewer than
 * `STARTER_ITEM_LIMIT` items. At that count the next add (the 7th when the limit is 6) is "needed".
 * Items already saved stay viewable, editable and exportable.
 */
export function planGate({ authStatus, plan, canChoose, itemCount }: PlanGateInput): PlanGate {
  if (authStatus === 'loading') return 'checking';
  if (authStatus === 'signedOut' || !canChoose) return 'open';
  if (plan === undefined || itemCount === undefined) return 'checking';
  if (plan !== null) return 'open';
  return itemCount < STARTER_ITEM_LIMIT ? 'open' : 'needed';
}

/** Items that count toward the starter allowance. The sample collection does not use it up. */
export function starterItemCount(items: readonly { id: string }[]): number {
  return items.filter((item) => !isSampleId(item.id)).length;
}

/** Free items left for a signed-in account with no plan; 0 once used. */
export function starterItemsLeft(itemCount: number): number {
  return Math.max(0, STARTER_ITEM_LIMIT - itemCount);
}
