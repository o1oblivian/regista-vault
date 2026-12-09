import { router } from 'expo-router';
import { useEffect, useRef } from 'react';

import { useRemindersEnabled } from '@/db/hooks';

import { getNotifications } from './notificationsModule';
import { reminderPlanSignature } from './reminderPlan';
import { cancelAllReminders, configureNotificationHandler, replaceScheduledReminders } from './scheduler';
import { useReminderPlan } from './useReminderPlan';

configureNotificationHandler();

/**
 * Renders nothing. Keeps the device's scheduled notifications equal to the current reminder plan while
 * reminders are on (and clears them when off), and opens the item when a reminder is tapped.
 * Does nothing at all when this build has no notifications support.
 */
export function ReminderSync() {
  const { data: enabled } = useRemindersEnabled();
  const plan = useReminderPlan();
  const lastApplied = useRef<string | null>(null);

  useEffect(() => {
    if (enabled === undefined || !getNotifications()) return;
    const signature = enabled ? reminderPlanSignature(plan) : 'off';
    if (signature === lastApplied.current) return;
    lastApplied.current = signature;

    const apply = enabled ? replaceScheduledReminders(plan) : cancelAllReminders();
    apply.catch((error: unknown) => {
      // Let the next change retry instead of believing the schedule is in place.
      lastApplied.current = null;
      console.log('Could not update reminders', error);
    });
  }, [enabled, plan]);

  useEffect(() => {
    const Notifications = getNotifications();
    if (!Notifications) return;
    const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
      const data = response.notification.request.content.data;
      const assetId = data?.assetId;
      if (typeof assetId === 'string') router.push({ pathname: '/asset/[id]', params: { id: assetId } });
      // A recall summary names no single item, so it opens the full list.
      else if (data?.type === 'recall') router.push('/recalls');
    });
    return () => subscription.remove();
  }, []);

  return null;
}
