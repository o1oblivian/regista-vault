import { useSQLiteContext } from 'expo-sqlite';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { todayIso } from '@/lib/dates';

import { fetchGlobalFeed } from './globalFeed';
import { registerRecallBackgroundTask } from './recallBackground';
import { runRecallMonitor } from './recallMonitor';
import { deliverRecallAlerts } from './recallNotifier';

/**
 * Renders nothing. Checks for recalls when the app opens and each time it returns to the foreground, and asks
 * the system for periodic background checks. A check downloads only the public list and matches it on the phone.
 */
export function RecallSync() {
  const db = useSQLiteContext();

  useEffect(() => {
    let running = false;
    let alive = true;

    const check = async () => {
      if (running) return;
      running = true;
      try {
        await runRecallMonitor(db, {
          today: todayIso(),
          now: Date.now(),
          globalFeed: fetchGlobalFeed,
          notify: (alerts) => deliverRecallAlerts(alerts, { prompt: true }),
        });
      } catch (error) {
        console.warn('Recall check failed', error);
      } finally {
        if (alive) running = false;
      }
    };

    void check();
    void registerRecallBackgroundTask();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void check();
    });
    return () => {
      alive = false;
      subscription.remove();
    };
  }, [db]);

  return null;
}
