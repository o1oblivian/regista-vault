import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { registerAnalyticsSink, trackAnalyticsEvent, type WelcomeAnalyticsEvent } from './events';

describe('welcome analytics events', () => {
  it('forwards validated events to registered sinks and unsubscribes cleanly', () => {
    const seen: WelcomeAnalyticsEvent[] = [];
    const stop = registerAnalyticsSink((event) => seen.push(event));
    trackAnalyticsEvent({ name: 'welcome_screen_viewed' });
    trackAnalyticsEvent({ name: 'welcome_specimen_toggled', properties: { tab: 'tax' } });
    trackAnalyticsEvent({ name: 'welcome_cta_tapped', properties: { action: 'offline' } });
    stop();
    trackAnalyticsEvent({ name: 'welcome_screen_viewed' });
    assert.deepEqual(seen, [
      { name: 'welcome_screen_viewed' },
      { name: 'welcome_specimen_toggled', properties: { tab: 'tax' } },
      { name: 'welcome_cta_tapped', properties: { action: 'offline' } },
    ]);
  });

  it('never lets a failing sink break the welcome screen', () => {
    const stop = registerAnalyticsSink(() => {
      throw new Error('sink failed');
    });
    assert.doesNotThrow(() => trackAnalyticsEvent({ name: 'welcome_screen_viewed' }));
    stop();
  });
});
