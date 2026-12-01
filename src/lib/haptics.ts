import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

/**
 * Restrained haptic vocabulary. Each call is fire-and-forget: feedback is a nicety, so a device
 * without a haptic engine (or with it switched off) must never surface an error or delay the UI.
 */
function fire(effect: () => Promise<void>): void {
  if (Platform.OS === 'web') return;
  effect().catch(() => {});
}

export const haptics = {
  /** A selection changed: a filter, segment or tab. */
  select: () => fire(() => Haptics.selectionAsync()),
  /** A light physical tap for pressing a shortcut. */
  tap: () => fire(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  /** A weightier click for a decisive moment such as sealing a record. */
  thud: () => fire(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Rigid)),
  /** Something succeeded: unlocked, completed, exported. */
  success: () => fire(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
  /** Something was refused or failed. */
  error: () => fire(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)),
};
