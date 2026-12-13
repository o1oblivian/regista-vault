import { createContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Appearance, useColorScheme } from 'react-native';

import { keyValueStore } from '@/lib/keyValueStore';

import { applyAccent, resolveAccentId, type AccentId } from './accents';
import { Colors, type ThemePalette, type ThemeScheme } from './tokens';

export type ThemePreference = 'system' | 'light' | 'dark';

export const THEME_PREFERENCES: readonly ThemePreference[] = ['system', 'light', 'dark'];

/** Dark is the app's own look. Light and "follow the phone" stay available in Settings. */
const DEFAULT_THEME_PREFERENCE: ThemePreference = 'dark';

// v2 drops the old light default so a phone that never picked a theme opens in dark.
const STORAGE_KEY = 'gearos.theme-preference.v2';
const ACCENT_KEY = 'gearos.accent';

export interface ThemeContextValue {
  /** What the user picked in Settings. */
  preference: ThemePreference;
  setPreference: (preference: ThemePreference) => void;
  /** The scheme actually in effect (`system` resolved to light or dark). */
  /** The personal accent color picked in Settings. */
  accent: AccentId;
  setAccent: (accent: AccentId) => void;
  scheme: ThemeScheme;
  colors: ThemePalette;
}

export const ThemeContext = createContext<ThemeContextValue | null>(null);

function isThemePreference(value: string | null): value is ThemePreference {
  return value === 'system' || value === 'light' || value === 'dark';
}

/** Synchronous read so the first frame already uses the saved theme (no flash of the wrong palette). */
function readStoredPreference(): ThemePreference {
  try {
    const stored = keyValueStore.getItemSync(STORAGE_KEY);
    return isThemePreference(stored) ? stored : DEFAULT_THEME_PREFERENCE;
  } catch {
    return DEFAULT_THEME_PREFERENCE;
  }
}

function readStoredAccent(): AccentId {
  try {
    return resolveAccentId(keyValueStore.getItemSync(ACCENT_KEY));
  } catch {
    return resolveAccentId(null);
  }
}

/**
 * Single source of truth for the palette. Resolves System / Light / Dark, persists the
 * choice and tells the OS, so native pieces (alerts, pickers, keyboards) match the app.
 */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const systemScheme = useColorScheme();
  const [preference, setPreferenceState] = useState<ThemePreference>(readStoredPreference);
  const [accent, setAccentState] = useState<AccentId>(readStoredAccent);

  useEffect(() => {
    // The browser build has no OS-level override to set.
    if (typeof Appearance.setColorScheme === 'function') {
      Appearance.setColorScheme(preference === 'system' ? 'unspecified' : preference);
    }
  }, [preference]);

  useEffect(() => {
    try {
      if (keyValueStore.getItemSync(ACCENT_KEY) !== accent) keyValueStore.setItemSync(ACCENT_KEY, accent);
    } catch {
      // A retired swatch still resolves for this session if the rewrite fails.
    }
  }, [accent]);

  const setPreference = (next: ThemePreference) => {
    setPreferenceState(next);
    try {
      keyValueStore.setItemSync(STORAGE_KEY, next);
    } catch (error) {
      console.warn('Could not save the theme preference', error);
    }
  };

  const setAccent = (next: AccentId) => {
    setAccentState(next);
    try {
      keyValueStore.setItemSync(ACCENT_KEY, next);
    } catch {
      // The choice still applies for this session; it just will not survive a restart.
    }
  };

  const scheme: ThemeScheme =
    preference === 'system' ? (systemScheme === 'dark' ? 'dark' : 'light') : preference;

  const colors = useMemo(() => applyAccent(Colors[scheme], scheme, accent), [scheme, accent]);

  return (
    <ThemeContext.Provider value={{ preference, setPreference, scheme, colors, accent, setAccent }}>
      {children}
    </ThemeContext.Provider>
  );
}
