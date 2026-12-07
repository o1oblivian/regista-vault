import { Alert, Platform, type AlertButton } from 'react-native';

/**
 * react-native-web ships `Alert.alert` as an empty function, so on the web preview every confirm dialog in the
 * app (delete, sign out, restore, cancel plan) silently does nothing and the action looks broken. This gives the
 * web build the browser's own dialogs instead. Phones are unaffected: nothing here runs off the web.
 *
 * - No buttons or one button: a notice, then that button's action.
 * - Two or more: the browser asks about the first action button (anything not styled "cancel"). OK runs it,
 *   Cancel runs the cancel button's action if there is one. With several action buttons it asks about each in turn.
 */
function install(): void {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;

  Alert.alert = (title: string, message?: string, buttons?: AlertButton[]): void => {
    const text = message ? `${title}\n\n${message}` : title;
    const all = buttons ?? [];

    if (all.length <= 1) {
      window.alert(text);
      all[0]?.onPress?.();
      return;
    }

    const cancel = all.find((button) => button.style === 'cancel');
    const actions = all.filter((button) => button !== cancel);
    for (const action of actions) {
      const label = action.text ? `\n\nOK: ${action.text}.  Cancel: ${cancel?.text ?? 'close'}.` : '';
      if (window.confirm(`${text}${label}`)) {
        action.onPress?.();
        return;
      }
    }
    cancel?.onPress?.();
  };
}

install();
