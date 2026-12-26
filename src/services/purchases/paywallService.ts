import { optionalModule } from '@/lib/optionalModule';

import { purchasesAvailable } from './purchasesService';

type PaywallUiModule = typeof import('react-native-purchases-ui');

// Native-backed and absent from Expo Go and builds made before this library was added, so it is loaded lazily:
// without it the hosted paywall is unavailable and the app keeps its own plan screens.
const getUiModule = optionalModule(() => require('react-native-purchases-ui') as PaywallUiModule);

/**
 * RevenueCat's hosted paywall UI module, or null when this build does not contain it or RevenueCat is not started.
 */
export function hostedPaywallUi(): PaywallUiModule | null {
  if (!purchasesAvailable()) return null;
  return getUiModule();
}

/** True when the hosted paywall can be presented in this build. */
export function hostedPaywallAvailable(): boolean {
  return hostedPaywallUi() !== null;
}
