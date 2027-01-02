/** Validated analytics events for the welcome landing screen. Values contain no personal data. */
export type WelcomeSpecimenTab = 'warranty' | 'insurance' | 'tax';
export type WelcomeCtaAction = 'primary' | 'sign_in' | 'offline';

export type WelcomeAnalyticsEvent =
  | { name: 'welcome_screen_viewed' }
  | { name: 'welcome_specimen_toggled'; properties: { tab: WelcomeSpecimenTab } }
  | { name: 'welcome_cta_tapped'; properties: { action: WelcomeCtaAction } };

type AnalyticsSink = (event: WelcomeAnalyticsEvent) => void;

const sinks = new Set<AnalyticsSink>();

/** Registers a lightweight sink (for example a host app analytics adapter). Returns an unsubscribe function. */
export function registerAnalyticsSink(sink: AnalyticsSink): () => void {
  sinks.add(sink);
  return () => {
    sinks.delete(sink);
  };
}

/**
 * Records one welcome event without ever affecting the UI. The repo has no third-party analytics provider, so this
 * stays a tiny optional sink instead of adding a network dependency or personal payloads to the auth screen.
 */
export function trackAnalyticsEvent(event: WelcomeAnalyticsEvent): void {
  for (const sink of sinks) {
    try {
      sink(event);
    } catch {
      // Analytics must never interrupt the welcome flow.
    }
  }
}
