import { DarkTheme, DefaultTheme, ThemeProvider as RouterThemeProvider, type Theme } from 'expo-router';
import type { ReactNode } from 'react';

import { DISPLAY_FONT, HEADING_FONT, LABEL_FONT } from './tokens';
import { useTheme, useThemeScheme } from './useTheme';

/** Maps the Regista palette onto React Navigation so headers, sheets and cards match. */
function useNavigationTheme(): Theme {
  const scheme = useThemeScheme();
  const colors = useTheme();
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;

  return {
    ...base,
    // Header titles use the bold slot. Each Montserrat weight is its own family, so no fontWeight is set.
    fonts: {
      ...base.fonts,
      medium: { fontFamily: LABEL_FONT, fontWeight: '400' },
      bold: { fontFamily: HEADING_FONT, fontWeight: '400' },
      heavy: { fontFamily: DISPLAY_FONT, fontWeight: '400' },
    },
    colors: {
      ...base.colors,
      primary: colors.accent,
      background: colors.background,
      card: colors.background,
      text: colors.text,
      border: colors.border,
      notification: colors.danger,
    },
  };
}

export function NavigationThemeProvider({ children }: { children: ReactNode }) {
  return <RouterThemeProvider value={useNavigationTheme()}>{children}</RouterThemeProvider>;
}
