import { Alert } from 'react-native';

import type { PlanGroup } from '@/types/subscription';

import { openPlanChooser } from './openPlanChooser';

/** Shows the soft sell, then the plan chooser (or sign-up) when they accept. */
export function offerPlanUpsell(
  signedIn: boolean,
  copy: { title: string; message: string; action: string },
  group: PlanGroup
): void {
  Alert.alert(copy.title, copy.message, [
    { text: 'Not now', style: 'cancel' },
    { text: copy.action, onPress: () => openPlanChooser(signedIn, group) },
  ]);
}
