import type { ThemePalette, ThemeScheme } from './themeTypes';

export const ACCENT_IDS = ['ink', 'signal', 'oxblood', 'rust', 'mustard', 'bottle', 'verdigris', 'prussian', 'aubergine', 'rose', 'sepia'] as const;
export type AccentId = (typeof ACCENT_IDS)[number];

export const DEFAULT_ACCENT: AccentId = 'ink';

interface AccentDefinition {
  label: string;
  /** Fill for the primary action and focus, and the color on top of it. Ink is the palette's own default. */
  dark: { color: string; on: string };
  light: { color: string; on: string };
}

/**
 * Personal colors for the one accent the app uses. Only the accent changes; surfaces, status colors and
 * category colors stay put so every choice keeps the same contrast and the same meaning for red and green.
 * Light values are deep enough for 4.5:1 against white; dark values are bright enough against black.
 */
export const ACCENTS: Record<AccentId, AccentDefinition> = {
  ink: {
    label: 'Ink',
    dark: { color: '#FFFFFF', on: '#000000' },
    light: { color: '#000000', on: '#FFFFFF' },
  },
  signal: {
    label: 'Signal red',
    dark: { color: '#FF5A5F', on: '#1A0002' },
    light: { color: '#C8102E', on: '#FFFFFF' },
  },
  oxblood: {
    label: 'Oxblood',
    dark: { color: '#E58B80', on: '#220604' },
    light: { color: '#8B2E2A', on: '#FFFFFF' },
  },
  rust: {
    label: 'Rust',
    dark: { color: '#F2A06A', on: '#240D00' },
    light: { color: '#A04312', on: '#FFFFFF' },
  },
  mustard: {
    label: 'Mustard',
    dark: { color: '#E8B93C', on: '#241A00' },
    light: { color: '#8A6200', on: '#FFFFFF' },
  },
  bottle: {
    label: 'Bottle green',
    dark: { color: '#7CCBA0', on: '#04180E' },
    light: { color: '#1F5C3F', on: '#FFFFFF' },
  },
  verdigris: {
    label: 'Verdigris',
    dark: { color: '#5BC9C3', on: '#021615' },
    light: { color: '#0E6A68', on: '#FFFFFF' },
  },
  prussian: {
    label: 'Prussian blue',
    dark: { color: '#8DB4E8', on: '#050F1E' },
    light: { color: '#24456E', on: '#FFFFFF' },
  },
  aubergine: {
    label: 'Aubergine',
    dark: { color: '#D9A3D2', on: '#1A0618' },
    light: { color: '#6A2C63', on: '#FFFFFF' },
  },
  rose: {
    label: 'Dusty rose',
    dark: { color: '#EDA9B8', on: '#220810' },
    light: { color: '#9A4558', on: '#FFFFFF' },
  },
  sepia: {
    label: 'Sepia',
    dark: { color: '#D4AC82', on: '#1C1004' },
    light: { color: '#6E4B2A', on: '#FFFFFF' },
  },
};

export function isAccentId(value: string | null | undefined): value is AccentId {
  return ACCENT_IDS.some((id) => id === value);
}

/** The palette with the chosen accent swapped in. The default accent returns the palette untouched. */
export function applyAccent(palette: ThemePalette, scheme: ThemeScheme, accent: AccentId): ThemePalette {
  if (accent === DEFAULT_ACCENT) return palette;
  const { color, on } = ACCENTS[accent][scheme];
  return { ...palette, accent: color, brand: color, onBrand: on };
}
