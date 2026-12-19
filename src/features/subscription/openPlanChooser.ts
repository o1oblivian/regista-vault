import { router } from 'expo-router';

import type { PlanGroup } from '@/types/subscription';

/**
 * Where "Choose a plan" goes: the plan chooser for someone signed in, or the sign-up form for a phone with nobody
 * signed in, because a plan belongs to an account. `group` opens Residential or Commercial when the pitch is specific.
 */
export function openPlanChooser(signedIn: boolean, group?: PlanGroup): void {
  if (signedIn) {
    router.push(group ? { pathname: '/subscription', params: { group } } : '/subscription');
    return;
  }
  router.push({ pathname: '/account', params: { mode: 'sign-up' } });
}
