/** What the server says about this account's setup. `unknown` is offline, signed out, or the table not there yet. */
export type RemoteOnboarding = 'pending' | 'completed' | 'incomplete' | 'unknown';

/**
 *  - `checking`: still reading the saved session or the profile. Nothing is shown yet.
 *  - `welcome`: nobody is signed in and they have not chosen to carry on without an account.
 *  - `required`: signed in, but setup is not finished.
 *  - `done`: the app can open.
 */
export type OnboardingGate = 'checking' | 'welcome' | 'required' | 'done';

export interface GateInput {
  /** The saved session has been read. */
  authReady: boolean;
  signedIn: boolean;
  /** Nobody is signed in and they chose "Continue without an account" (or accounts are not set up in this build). */
  localOnly: boolean;
  /** This phone's flag for the account: undefined while it loads, null when there is no row yet. */
  local: boolean | null | undefined;
  remote: RemoteOnboarding;
}

/**
 * Where the person stands.
 *  - Nobody signed in: the welcome screen, until they choose to carry on without an account.
 *  - Completed on this phone: done.
 *  - Otherwise the server decides when it answers. An answer of "completed" is done. Anything else (not completed,
 *    no row, or no answer) keeps the account on the setup screens, so a failed lookup never opens the home screen
 *    for an account that has not finished.
 */
export function decideGate({ authReady, signedIn, localOnly, local, remote }: GateInput): OnboardingGate {
  if (!authReady) return 'checking';
  if (!signedIn) return localOnly ? 'done' : 'welcome';
  if (local === undefined) return 'checking';
  if (local === true) return 'done';
  if (remote === 'pending') return 'checking';
  if (remote === 'completed') return 'done';
  return 'required';
}

/** Routes that stay reachable whatever the gate says: the email links that sign a person in, and the terms. */
const ALWAYS_OPEN: readonly string[] = ['auth', 'new-password', 'terms'];

/** Where to send the person, or null to leave them where they are. `first` is the first segment of the route. */
export function gateRedirect(gate: OnboardingGate, first: string | undefined): '/welcome' | '/intro' | '/(tabs)' | null {
  if (first && ALWAYS_OPEN.includes(first)) return null;
  switch (gate) {
    case 'welcome':
      return first === '(auth)' ? null : '/welcome';
    case 'required':
      return first === '(onboarding)' ? null : '/intro';
    case 'done':
      return first === '(auth)' || first === '(onboarding)' ? '/(tabs)' : null;
    default:
      return null;
  }
}
