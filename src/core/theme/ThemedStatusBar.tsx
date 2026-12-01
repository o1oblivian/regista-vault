import { StatusBar } from 'expo-status-bar';

import { useThemeScheme } from './useTheme';

/** Status bar icons follow the in-app theme, not just the system one. */
export function ThemedStatusBar() {
  return <StatusBar style={useThemeScheme() === 'dark' ? 'light' : 'dark'} />;
}
