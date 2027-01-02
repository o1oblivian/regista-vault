/** What the server says about this account's setup. `unknown` is offline, signed out, or the table not there yet. */
export type RemoteOnboarding = 'pending' | 'completed' | 'incomplete' | 'unknown';

/**
 *  - `checking`: still reading the saved session or the profile. Nothing is shown yet.
 *  - `welcome`: nobody is signed in and they have not chosen to carry on without an account.
 *  - `required`: setup is not finished. Auth, or "Continue without an account", has already happened.
 *  - `done`: the app can open.
 */
export type OnboardingGate = 'checking' | 'welcome' | 'required' | 'done';

export interface GateInput {
  /** The saved session has been read. */
  authReady: boolean;
  signedIn: boolean;
  /** Nobody is signed in and they chose "Continue without an account" during this visit. */
  localOnly: boolean;
  /**
   * A previous visit without an account finished setup. Undefined while that row is still being read.
   * Ignored once someone is signed in: the account's own profile decides.
   */
  guestCompleted: boolean | undefined;
  /** This phone's flag for the account: undefined while it loads, null when there is no row yet. */
  local: boolean | null | undefined;
  remote: RemoteOnboarding;
}

/**
 * Where the person stands.
 *  - Nobody signed in, and they have not finished setup on this phone: the auth screen.
 *  - They chose "Continue without an account" and have not finished: account setup (and plans, for a Commercial account).
 *  - They finished that once: the vault, including the next time the app opens.
 *  - Signed in and completed on this phone: done, without asking the server.
 *  - Otherwise the server decides. An answer of "completed" is done. Anything else keeps the account in setup, so a
 *    failed lookup never opens the home screen for an account that has not finished.
 */
export function decideGate({ authReady, signedIn, localOnly, guestCompleted, local, remote }: GateInput): OnboardingGate {
  if (!authReady) return 'checking';
  if (!signedIn) {
    // Launching signed out always opens the welcome screen. A guest setup only continues inside the session where
    // "Explore offline first" was tapped; relaunching with no Supabase session returns to /welcome.
    if (!localOnly) return 'welcome';
    if (guestCompleted === undefined) return 'checking';
    return guestCompleted ? 'done' : 'required';
  }
  if (local === undefined) return 'checking';
  if (local === true) return 'done';
  if (remote === 'pending') return 'checking';
  if (remote === 'completed') return 'done';
  return 'required';
}

/** Routes that stay reachable whatever the gate says: the email links that sign a person in, and the terms. */
const ALWAYS_OPEN: readonly string[] = ['auth', 'new-password', 'terms'];

/** Where to send the person, or null to leave them where they are. `first` is the first segment of the route. */
export function gateRedirect(gate: OnboardingGate, first: string | undefined): '/welcome' | '/account-type' | '/(tabs)' | null {
  if (first && ALWAYS_OPEN.includes(first)) return null;
  switch (gate) {
    case 'welcome':
      return first === '(auth)' ? null : '/welcome';
    case 'required':
      return first === '(onboarding)' ? null : '/account-type';
    case 'done':
      return first === '(auth)' || first === '(onboarding)' ? '/(tabs)' : null;
    default:
      return null;
  }
}
