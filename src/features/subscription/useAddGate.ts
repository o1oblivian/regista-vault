import { useCallback } from 'react';
import { Alert } from 'react-native';

import { useStarterItemCount } from '@/db/hooks';
import { useAuth } from '@/features/auth/AuthContext';

import { openPlanChooser } from './openPlanChooser';
import { itemLimitApplies } from './planChoiceMode';
import { planGate, planNeededCopy, type PlanGate, type PlanNeededFor } from './planGate';
import { useEffectiveTierId } from './usePlan';

/**
 * The free-items rule for the form that saves an item. Filling the form in is never blocked: the person can scan,
 * search and fill in a 7th item. Only saving it needs a plan, and `askForPlan` says so, then sends them to the
 * plan chooser, or to a free account first when nobody is signed in (a plan belongs to an account). The form
 * stays open underneath, so nothing typed is lost.
 *
 * The count is the live vault: samples, the Bin and another account's hidden rows are not in it, and neither is
 * any stored lifetime counter. An empty vault never asks for a plan.
 */
export function useAddGate(): { gate: PlanGate; askForPlan: (purpose?: PlanNeededFor) => void } {
  const { status } = useAuth();
  const tierId = useEffectiveTierId();
  const { data: itemCount } = useStarterItemCount();
  const plan = tierId === undefined ? undefined : tierId === null ? null : { tierId };
  const gate = planGate({ authStatus: status, plan, canChoose: itemLimitApplies(), itemCount });
  const signedIn = status === 'signedIn';

  const askForPlan = useCallback((purpose: PlanNeededFor = 'save') => {
    const copy = planNeededCopy(signedIn, purpose);
    Alert.alert(copy.title, copy.message, [
      { text: 'Not now', style: 'cancel' },
      {
        text: copy.action,
        onPress: () => openPlanChooser(signedIn),
      },
    ]);
  }, [signedIn]);

  return { gate, askForPlan };
}
