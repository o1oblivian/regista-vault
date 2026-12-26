import type { OnboardingGate } from '@/features/onboarding/onboardingGate';
import type { SubscriptionTierId } from '@/types/subscription';

export interface OnboardingPaywallOffer {
  /** Where setup stands. The paywall waits until setup is finished. */
  gate: OnboardingGate;
  /** The plan that removes the free limit, inherited plans included. Undefined while it is still loading. */
  effectiveTierId: SubscriptionTierId | null | undefined;
  /** Whether the one-time paywall was already shown or closed on this phone. Undefined while it loads. */
  alreadySeen: boolean | undefined;
  /** Whether the running build can present RevenueCat's hosted paywall. */
  paywallAvailable: boolean;
  /** First segment of the current route. The paywall only opens over the main tabs, never inside setup. */
  route: string | undefined;
}

/**
 * Whether the one-time hosted paywall should open after setup finishes for someone with no plan. It stays quiet for
 * subscribers, accounts with an inherited plan, builds without the paywall, and once it has been shown.
 */
export function shouldOfferOnboardingPaywall(input: OnboardingPaywallOffer): boolean {
  if (!input.paywallAvailable) return false;
  if (input.gate !== 'done') return false;
  if (input.route !== '(tabs)') return false;
  if (input.alreadySeen !== false) return false;
  return input.effectiveTierId === null;
}
