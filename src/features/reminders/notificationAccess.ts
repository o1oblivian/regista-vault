export type NotificationPlatform = 'ios' | 'android' | 'web';

/**
 * What to do after `requestPermissionsAsync`. A grant is enough. Android keeps reporting denied after the
 * system dialog, and a phone that will not ask again has to be opened in Settings.
 */
export function notificationAccessAfterAsk(input: {
  granted: boolean;
  canAskAgain?: boolean;
  platform: NotificationPlatform;
}): 'granted' | 'open-settings' | 'denied' {
  if (input.granted) return 'granted';
  if (input.canAskAgain === false || input.platform === 'android') return 'open-settings';
  return 'denied';
}
