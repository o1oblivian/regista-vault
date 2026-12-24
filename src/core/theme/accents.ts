import type { ThemePalette, ThemeScheme } from './themeTypes';

export const ACCENT_IDS = [
  'ink',
  'signal',
  'oxblood',
  'rust',
  'mustard',
  'bottle',
  'verdigris',
  'prussian',
  'aubergine',
  'rose',
  'sepia',
] as const;
export type AccentId = (typeof ACCENT_IDS)[number];

export const DEFAULT_ACCENT: AccentId = 'ink';

/** The short-lived eight-swatch palette, kept so a saved choice lands on the nearest swatch instead of resetting. */
const LEGACY_ACCENTS: Record<string, AccentId> = {
  amber: 'mustard',
  orange: 'rust',
  emerald: 'bottle',
  cobalt: 'prussian',
  titanium: 'ink',
};

interface AccentTone {
  /** Icons and labels. On dark this is the luminous swatch, tuned for `#000000`. */
  color: string;
  /** Primary button fill. Separate from `color` so the label can glow while the button still carries readable text. */
  fill: string;
  /** Text drawn on `fill`. */
  on: string;
}

interface AccentDefinition {
  label: string;
  dark: AccentTone;
  light: AccentTone;
}

/**
 * Personal colors for the one accent the app uses. Only the accent changes; surfaces, status colors and
 * category colors stay put so every choice keeps the same contrast and the same meaning for red and green.
 * Light values are deep enough for 4.5:1 against white; dark values are bright enough against black.
 */
export const ACCENTS: Record<AccentId, AccentDefinition> = {
  ink: {
    label: 'Ink',
    dark: { color: '#FFFFFF', fill: '#FFFFFF', on: '#000000' },
    light: { color: '#041E42', fill: '#041E42', on: '#FFFFFF' },
  },
  signal: {
    label: 'Signal red',
    dark: { color: '#FF5A5F', fill: '#FF5A5F', on: '#1A0002' },
    light: { color: '#C8102E', fill: '#C8102E', on: '#FFFFFF' },
  },
  oxblood: {
    label: 'Oxblood',
    dark: { color: '#E58B80', fill: '#E58B80', on: '#220604' },
    light: { color: '#8B2E2A', fill: '#8B2E2A', on: '#FFFFFF' },
  },
  rust: {
    label: 'Rust',
    dark: { color: '#F2A06A', fill: '#F2A06A', on: '#240D00' },
    light: { color: '#A04312', fill: '#A04312', on: '#FFFFFF' },
  },
  mustard: {
    label: 'Mustard',
    dark: { color: '#E8B93C', fill: '#E8B93C', on: '#241A00' },
    light: { color: '#8A6200', fill: '#8A6200', on: '#FFFFFF' },
  },
  bottle: {
    label: 'Bottle green',
    dark: { color: '#7CCBA0', fill: '#7CCBA0', on: '#04180E' },
    light: { color: '#1F5C3F', fill: '#1F5C3F', on: '#FFFFFF' },
  },
  verdigris: {
    label: 'Verdigris',
    dark: { color: '#5BC9C3', fill: '#5BC9C3', on: '#021615' },
    light: { color: '#0E6A68', fill: '#0E6A68', on: '#FFFFFF' },
  },
  prussian: {
    label: 'Prussian blue',
    dark: { color: '#8DB4E8', fill: '#8DB4E8', on: '#050F1E' },
    light: { color: '#24456E', fill: '#24456E', on: '#FFFFFF' },
  },
  aubergine: {
    label: 'Aubergine',
    dark: { color: '#D9A3D2', fill: '#D9A3D2', on: '#1A0618' },
    light: { color: '#6A2C63', fill: '#6A2C63', on: '#FFFFFF' },
  },
  rose: {
    label: 'Dusty rose',
    dark: { color: '#EDA9B8', fill: '#EDA9B8', on: '#220810' },
    light: { color: '#9A4558', fill: '#9A4558', on: '#FFFFFF' },
  },
  sepia: {
    label: 'Sepia',
    dark: { color: '#D4AC82', fill: '#D4AC82', on: '#1C1004' },
    light: { color: '#6E4B2A', fill: '#6E4B2A', on: '#FFFFFF' },
  },
};

export function isAccentId(value: string | null | undefined): value is AccentId {
  return ACCENT_IDS.some((id) => id === value);
}

/** The saved accent, including a choice made on the previous palette. Unknown values become Ink. */
export function resolveAccentId(value: string | null | undefined): AccentId {
  if (isAccentId(value)) return value;
  return (value && LEGACY_ACCENTS[value]) || DEFAULT_ACCENT;
}

/** Settings switch, on: 28% of the accent over black, so the track is a tint rather than a solid block. */
export function accentSwitchTrack(color: string): string {
  return mixHex(color, '#000000', 0.28);
}

/**
 * How much of the accent each cost-basis slice keeps, largest first. The rest is black, so a red accent stays red
 * and a blue one stays blue. The last step is the remainder, including Other.
 */
export const ACCENT_RIBBON_WEIGHTS = [1, 0.72, 0.48, 0.28, 0.15] as const;

/** An opaque shade of `color` for slice `index`. Later slices are darker steps of the same colour, never a neutral. */
export function accentRibbonShade(color: string, index: number): string {
  const weight = ACCENT_RIBBON_WEIGHTS[Math.min(Math.max(index, 0), ACCENT_RIBBON_WEIGHTS.length - 1)];
  return weight === 1 ? color : mixHex(color, '#000000', weight);
}

function hexChannel(hex: string, offset: number): number {
  return parseInt(hex.slice(offset, offset + 2), 16);
}

/** `weight` is how much of `source` to keep. The rest comes from `target`. */
export function mixHex(source: string, target: string, weight: number): string {
  const channels = [1, 3, 5].map((offset) => {
    const mixed = hexChannel(source, offset) * weight + hexChannel(target, offset) * (1 - weight);
    return Math.max(0, Math.min(255, Math.round(mixed)))
      .toString(16)
      .padStart(2, '0');
  });
  return `#${channels.join('')}`;
}

/**
 * The accent, pulled toward a quiet neutral. Used for the ledger's lower line so the hue shows
 * without matching the white or black title.
 */
export function subtleAccent(color: string, scheme: ThemeScheme): string {
  const quiet = scheme === 'dark' ? '#8E8E8E' : '#4E4E4E';
  const weight = scheme === 'dark' ? 0.58 : 0.78;
  return mixHex(color, quiet, weight);
}

/** The palette with the chosen accent swapped in. The default accent returns the palette untouched. */
export function applyAccent(palette: ThemePalette, scheme: ThemeScheme, accent: AccentId): ThemePalette {
  if (accent === DEFAULT_ACCENT) return palette;
  const { color, fill, on } = ACCENTS[accent][scheme];
  return { ...palette, accent: color, brand: fill, onBrand: on };
}
