import { openDatabaseAsync } from 'expo-sqlite';
import { Platform } from 'react-native';

import { DATABASE_NAME } from '@/db/schema';
import { optionalModule } from '@/lib/optionalModule';

import { getNotifications, type NativeNotificationResponse } from './notificationsModule';
import { parseActionId } from './reminderActions';
import { handleReminderResponse, syncRemindersFromDb } from './reminderResponder';

/** The name the system knows the button-press handler by. */
export const REMINDER_ACTION_TASK = 'regista-reminder-actions';

const getTaskManager = optionalModule(
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  () => require('expo-task-manager') as typeof import('expo-task-manager')
);

/** Reads a button press out of whatever the system hands a background task. Anything else is ignored. */
export function responseFromTask(payload: unknown): NativeNotificationResponse | null {
  if (typeof payload !== 'object' || payload === null) return null;
  const { actionIdentifier, notification } = payload as {
    actionIdentifier?: unknown;
    notification?: { date?: unknown; request?: { identifier?: unknown; content?: { data?: unknown; dataString?: unknown } } };
  };
  if (typeof actionIdentifier !== 'string') return null;
  const request = notification?.request;
  if (!request || typeof request.identifier !== 'string') return null;

  let data = request.content?.data;
  // Some builds hand the payload over as a JSON string.
  if (typeof data !== 'object' || data === null) {
    const text = request.content?.dataString;
    try {
      data = typeof text === 'string' ? JSON.parse(text) : undefined;
    } catch {
      data = undefined;
    }
  }

  return {
    actionIdentifier,
    notification: {
      date: typeof notification?.date === 'number' ? notification.date : undefined,
      request: { identifier: request.identifier, content: { data: data as Record<string, unknown> | undefined } },
    },
  };
}

/**
 * A button pressed while the app is closed. It opens its own database connection, applies the press, and then
 * reschedules, since there is no open screen to do that. Resolves quietly when there is nothing to do.
 */
async function runInBackground(payload: unknown): Promise<void> {
  const response = responseFromTask(payload);
  const Notifications = getNotifications();
  if (!response || !Notifications) return;
  // Taps and "Custom time…" bring the app forward, and the open app handles them (they need a screen).
  const action = parseActionId(response.actionIdentifier, Notifications.DEFAULT_ACTION_IDENTIFIER);
  if (action.type === 'open' || action.type === 'custom') return;

  const db = await openDatabaseAsync(DATABASE_NAME);
  try {
    await handleReminderResponse(db, response, Notifications.DEFAULT_ACTION_IDENTIFIER);
    await syncRemindersFromDb(db);
  } finally {
    await db.closeAsync();
  }
}

// A task must be defined while the JS bundle loads, outside any component, so a background launch finds it.
// This file is imported by the root layout for that reason. Only Android runs it for button presses.
const taskManager = Platform.OS === 'android' ? getTaskManager() : null;
if (taskManager) {
  try {
    taskManager.defineTask(REMINDER_ACTION_TASK, async ({ data, error }) => {
      if (error) {
        console.log('Reminder action task failed', error);
        return;
      }
      try {
        await runInBackground(data);
      } catch (taskError) {
        console.log('Could not apply a reminder button in the background', taskError);
      }
    });
  } catch (error) {
    console.log('Could not define the reminder action task', error);
  }
}
