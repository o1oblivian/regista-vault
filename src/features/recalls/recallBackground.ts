import { isRunningInExpoGo } from 'expo';
import { openDatabaseAsync } from 'expo-sqlite';
import { Platform } from 'react-native';

import { DATABASE_NAME } from '@/db/schema';
import { todayIso } from '@/lib/dates';
import { optionalModule } from '@/lib/optionalModule';

import { fetchGlobalFeed } from './globalFeed';
import { deliverRecallAlerts } from './recallNotifier';
import { runRecallMonitor } from './recallMonitor';

/** The name the system knows the periodic recall check by. */
export const RECALL_TASK = 'regista-recall-check';

/** The system decides when it runs; this is the shortest wait it is asked to leave between runs. */
const MINIMUM_INTERVAL_SECONDS = 6 * 60 * 60;

// Both packages are native. A build without them (Expo Go, the web) keeps working without background checks.
// Requiring expo-background-fetch also prints its deprecation warning, so Expo Go never loads it.
const getTaskModules = optionalModule(() => {
  if (isRunningInExpoGo()) throw new Error('Background fetch is not available in Expo Go');
  return {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    TaskManager: require('expo-task-manager') as typeof import('expo-task-manager'),
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    BackgroundFetch: require('expo-background-fetch') as typeof import('expo-background-fetch'),
  };
});

/**
 * The work of one background wake-up. It opens its own connection to the on-device database, runs the same
 * check as the foreground, and never prompts for permission. Only the public recall list is downloaded.
 */
async function runInBackground(): Promise<'new' | 'none' | 'failed'> {
  const db = await openDatabaseAsync(DATABASE_NAME);
  try {
    const result = await runRecallMonitor(db, {
      today: todayIso(),
      now: Date.now(),
      globalFeed: fetchGlobalFeed,
      notify: (alerts) => deliverRecallAlerts(alerts, { prompt: false }),
    });
    return result.fetched || result.alerted > 0 ? 'new' : 'none';
  } finally {
    await db.closeAsync();
  }
}

// A task must be defined while the JS bundle loads, outside any component, so a background launch finds it.
// This file is imported by the root layout for that reason.
const modules = Platform.OS === 'web' ? null : getTaskModules();
if (modules) {
  try {
    const { TaskManager, BackgroundFetch } = modules;
    TaskManager.defineTask(RECALL_TASK, async () => {
      try {
        return (await runInBackground()) === 'new'
          ? BackgroundFetch.BackgroundFetchResult.NewData
          : BackgroundFetch.BackgroundFetchResult.NoData;
      } catch (error) {
        console.log('Background recall check failed', error);
        return BackgroundFetch.BackgroundFetchResult.Failed;
      }
    });
  } catch (error) {
    console.log('Could not define the background recall task', error);
  }
}

/**
 * Asks the system to wake the app now and then for a recall check, surviving app close and device restart.
 * Safe to call on every launch. Does nothing where background fetch is unavailable (web, Expo Go, a build without
 * the native modules) or switched off by the person in system settings.
 */
export async function registerRecallBackgroundTask(): Promise<void> {
  if (!modules) return;
  const { TaskManager, BackgroundFetch } = modules;
  try {
    const status = await BackgroundFetch.getStatusAsync();
    if (status === BackgroundFetch.BackgroundFetchStatus.Denied || status === BackgroundFetch.BackgroundFetchStatus.Restricted) {
      return;
    }
    if (await TaskManager.isTaskRegisteredAsync(RECALL_TASK)) return;
    await BackgroundFetch.registerTaskAsync(RECALL_TASK, {
      minimumInterval: MINIMUM_INTERVAL_SECONDS,
      stopOnTerminate: false,
      startOnBoot: true,
    });
  } catch (error) {
    // Expo Go and builds without the native part reject here. Foreground checks still run.
    console.log('Background recall checks are unavailable in this build', error);
  }
}
