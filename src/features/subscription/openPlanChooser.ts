import { router } from 'expo-router';

/**
 * Where "Choose a plan" goes: the plan chooser for someone signed in, or the sign-up form for a phone with nobody
 * signed in, because a plan belongs to an account.
 */
export function openPlanChooser(signedIn: boolean): void {
  if (signedIn) router.push('/subscription');
  else router.push({ pathname: '/account', params: { mode: 'sign-up' } });
}
