import { useContext } from 'react';

import { ThemeContext, type ThemeContextValue, type ThemePreference } from '@/context/ThemeContext';

import type { AccentId } from './accents';
import { GILT } from './palettes';
import type { ThemePalette, ThemeScheme } from './tokens';

function useThemeContext(): ThemeContextValue {
  const value = useContext(ThemeContext);
  if (!value) {
    throw new Error('useTheme must be called inside <ThemeProvider>.');
  }
  return value;
}

/** The active color palette. */
export function useTheme(): ThemePalette {
  return useThemeContext().colors;
}

/** Whether the app is currently in light or dark mode. */
export function useThemeScheme(): ThemeScheme {
  return useThemeContext().scheme;
}

/** The crest's gold for the active scheme. Reserved for luxury and provenance. */
export function useGilt(): string {
  return GILT[useThemeContext().scheme];
}

/** The Settings choice (System / Light / Dark) and its setter. */
export function useThemePreference(): {
  preference: ThemePreference;
  setPreference: (preference: ThemePreference) => void;
} {
  const { preference, setPreference } = useThemeContext();
  return { preference, setPreference };
}

/** The personal accent color and its setter. */
export function useAccent(): { accent: AccentId; setAccent: (accent: AccentId) => void } {
  const { accent, setAccent } = useThemeContext();
  return { accent, setAccent };
}
