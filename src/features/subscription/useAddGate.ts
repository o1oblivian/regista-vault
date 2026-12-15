import { router } from 'expo-router';
import { useCallback } from 'react';
import { Alert } from 'react-native';

import { useStarterItemCount } from '@/db/hooks';
import { useAuth } from '@/features/auth/AuthContext';

import { itemLimitApplies } from './planChoiceMode';
import { planGate, planNeededCopy, type PlanGate } from './planGate';
import { useEffectiveTierId } from './usePlan';

/**
 * The free-items rule for the form that saves an item. Filling the form in is never blocked: the person can scan,
 * search and fill in a 7th item. Only saving it needs a plan, and `askForPlan` says so, then sends them to the
 * plan chooser, or to a free account first when nobody is signed in (a plan belongs to an account). The form
 * stays open underneath, so nothing typed is lost.
 *
 * The count is every item on the phone, not the signed-in account's, so signing out is no way round the limit.
 */
export function useAddGate(): { gate: PlanGate; askForPlan: () => void } {
  const { status } = useAuth();
  const tierId = useEffectiveTierId();
  const { data: itemCount } = useStarterItemCount();
  const plan = tierId === undefined ? undefined : tierId === null ? null : { tierId };
  const gate = planGate({ authStatus: status, plan, canChoose: itemLimitApplies(), itemCount });
  const signedIn = status === 'signedIn';

  const askForPlan = useCallback(() => {
    const copy = planNeededCopy(signedIn);
    Alert.alert(copy.title, copy.message, [
      { text: 'Not now', style: 'cancel' },
      {
        text: copy.action,
        onPress: () => {
          if (signedIn) router.push('/subscription');
          else router.push({ pathname: '/account', params: { mode: 'sign-up' } });
        },
      },
    ]);
  }, [signedIn]);

  return { gate, askForPlan };
}
