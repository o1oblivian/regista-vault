import { router, useRootNavigationState } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';

import { useRemindersEnabled } from '@/db/hooks';
import { pruneReminderOverrides } from '@/db/repositories/reminderSettings';

import { getNotifications, type NativeNotificationResponse } from './notificationsModule';
import { REMINDER_ACTION_TASK } from './reminderBackground';
import { reminderPlanSignature } from './reminderPlan';
import { handleReminderResponse, type ResponseOutcome } from './reminderResponder';
import {
  applyReminderPlan,
  cancelAllReminders,
  configureNotificationHandler,
  enableBackgroundActions,
  prepareAndroidReminderChannel,
} from './scheduler';
import { useReminderPlanState } from './useReminderPlan';

configureNotificationHandler();
// The high-importance channel has to exist before the first reminder is handed to the system.
void prepareAndroidReminderChannel();

function open(outcome: ResponseOutcome): void {
  if (outcome.type === 'openAsset') router.push({ pathname: '/asset/[id]', params: { id: outcome.assetId } });
  else if (outcome.type === 'openAccessory') {
    router.push({ pathname: '/asset/new', params: { purchaseDate: outcome.purchaseDate, store: outcome.store } });
  }
  // A recall summary names no single item, so it opens the full list.
  else if (outcome.type === 'recalls') router.push('/recalls');
  else if (outcome.type === 'editTimes') router.push({ pathname: '/reminder/[id]', params: { id: outcome.itemId, focus: 'due' } });
}

/**
 * Renders nothing. Keeps the device's scheduled notifications equal to the current reminder plan while
 * reminders are on (and clears them when off), applies button presses on a reminder, and opens the item
 * when a reminder is tapped. Does nothing at all when this build has no notifications support.
 */
export function ReminderSync() {
  const db = useSQLiteContext();
  const { data: enabled } = useRemindersEnabled();
  const { plan, ready, pendingServiceIds } = useReminderPlanState();
  const lastApplied = useRef<string | null>(null);
  const navigationReady = Boolean(useRootNavigationState()?.key);
  const navigationReadyRef = useRef(false);
  /** A destination from a tap that arrived before the navigator existed (a cold start). */
  const pendingOutcome = useRef<ResponseOutcome | null>(null);

  useEffect(() => {
    // Web preview has no notification scheduler. Calling it only retries a failure.
    if (Platform.OS === 'web' || enabled === undefined || !ready || !getNotifications()) return;
    const signature = enabled ? reminderPlanSignature(plan) : 'off';
    if (signature === lastApplied.current) return;
    lastApplied.current = signature;

    // Buttons run without the app only once the system has the background handler. Find out before the first
    // schedule, so the buttons are registered the right way.
    const apply = prepareAndroidReminderChannel()
      .then(() => enableBackgroundActions(REMINDER_ACTION_TASK))
      .then(() => (enabled ? applyReminderPlan(plan) : cancelAllReminders()));
    apply.catch((error: unknown) => {
      // Let the next change retry instead of believing the schedule is in place.
      lastApplied.current = null;
      console.warn('Could not update reminders', error);
    });
  }, [enabled, plan, ready]);

  // Settings kept for a service that is finished, deleted, or whose snooze has fired are dropped.
  useEffect(() => {
    if (!ready) return;
    pruneReminderOverrides(db, pendingServiceIds, Date.now()).catch((error: unknown) => {
      console.warn('Could not tidy reminder settings', error);
    });
  }, [db, ready, pendingServiceIds]);

  useEffect(() => {
    const Notifications = getNotifications();
    if (!Notifications) return;

    const respond = async (response: NativeNotificationResponse) => {
      const outcome = await handleReminderResponse(db, response, Notifications.DEFAULT_ACTION_IDENTIFIER);
      if (outcome.type === 'none') return;
      if (navigationReadyRef.current) open(outcome);
      else pendingOutcome.current = outcome;
    };

    const subscription = Notifications.addNotificationResponseReceivedListener((response) => void respond(response));

    // A tap that launched the app arrives before any listener exists, so it is read once here.
    Notifications.getLastNotificationResponseAsync()
      .then((response) => {
        if (!response) return;
        void respond(response);
        return Notifications.clearLastNotificationResponseAsync();
      })
      .catch(() => undefined);

    return () => subscription.remove();
  }, [db]);

  // Navigation waits for the navigator, which a cold start has not built yet when the tap is read.
  useEffect(() => {
    navigationReadyRef.current = navigationReady;
    if (!navigationReady || !pendingOutcome.current) return;
    open(pendingOutcome.current);
    pendingOutcome.current = null;
  }, [navigationReady]);

  return null;
}
