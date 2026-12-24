import type { AssetCategory } from '@/types/asset';

export type ThemeScheme = 'light' | 'dark';

/** Semantic accents that have a full badge treatment (text + tint + hairline). */
export type ToneName = 'accent' | 'success' | 'warning' | 'danger';

/** A badge style: quiet neutral fill, a hairline in the status color and a legible foreground. */
export interface ToneStyle {
  foreground: string;
  background: string;
  border: string;
}

export interface ThemePalette {
  /** Text: primary, secondary (specs, captions) and muted (tertiary hints). */
  text: string;
  textSecondary: string;
  textMuted: string;

  /** Surfaces: canvas, level 1 (cards) and level 2 (elevated or selected). */
  background: string;
  backgroundElement: string;
  backgroundSelected: string;

  /** Intake bottom sheet surfaces. */
  backgroundSheet: string;
  backgroundSheetRow: string;
  backgroundSheetIcon: string;
  sheetHandle: string;
  /** Translucent sheet fill, laid over a blurred backdrop. */
  sheetSurface: string;

  /** Hairlines. `border` is the default; `borderSubtle` is for nested or quiet containers. */
  border: string;
  borderSubtle: string;

  /** The personal accent (navy ink by default on light): the primary action and focus only. Red is `danger`, never accent. */
  accent: string;
  brand: string;
  onBrand: string;
  /** High-contrast fill for the selected filter pill. */
  inverse: string;
  onInverse: string;

  danger: string;
  warning: string;
  success: string;

  /** Modal backdrop dim. */
  scrim: string;
  /** Inner edge darkening on photo frames. */
  vignette: string;
  shadow: string;
  /** Text and controls laid over the live camera feed. */
  onMedia: string;
  mediaOverlay: string;
  /** Lightbox: a near-black backdrop that stays dark in both themes, and the raised controls on it. */
  darkroom: string;
  darkroomRaised: string;

  tones: Record<ToneName, ToneStyle>;

  /** Muted, desaturated metals and stones that identify a category in charts. Never used for status. */
  categories: Record<AssetCategory, string>;
}

/** Palette keys that hold a plain color string (excludes `tones` and `categories`). */
export type ThemeColor = Exclude<keyof ThemePalette, 'tones' | 'categories'>;
