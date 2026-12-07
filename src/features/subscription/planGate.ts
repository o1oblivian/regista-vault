export type PlanGate = 'checking' | 'needed' | 'open';

export interface PlanGateInput {
  authStatus: 'loading' | 'signedOut' | 'signedIn';
  /** The signed-in account's active plan: undefined while it loads, null when there is none. */
  plan: unknown;
  /** False in a build where no plan can be bought or recorded, so asking for one would lock people out. */
  canChoose: boolean;
}

/**
 * Whether adding an item has to wait for a plan.
 *
 * Only a signed-in account is asked: a plan belongs to an account, so a phone with nobody signed in has no way to
 * buy one and keeps working as before. People who skipped the plan step can look around freely; the first time
 * they try to add something, this says "needed".
 */
export function planGate({ authStatus, plan, canChoose }: PlanGateInput): PlanGate {
  if (authStatus === 'loading') return 'checking';
  if (authStatus === 'signedOut' || !canChoose) return 'open';
  if (plan === undefined) return 'checking';
  return plan === null ? 'needed' : 'open';
}
