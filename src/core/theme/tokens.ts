import { Platform, type TextStyle } from 'react-native';

import { darkPalette, lightPalette } from './palettes';
import type { ThemePalette, ThemeScheme } from './themeTypes';

export type {
  ThemeColor,
  ThemePalette,
  ThemeScheme,
  ToneName,
  ToneStyle,
} from './themeTypes';

export const Colors: Record<ThemeScheme, ThemePalette> = {
  light: lightPalette,
  dark: darkPalette,
};

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

/**
 * One measure for every control. Buttons, fields and the time boxes share `height`. Chips share `chip`.
 * A row uses `gap`. A screen, card or sheet uses `pad`. Nothing else invents a height for a tappable box.
 */
export const Control = {
  height: 52,
  chip: 44,
  gap: Spacing.two,
  pad: Spacing.three,
  padX: Spacing.three,
} as const;

/**
 * Square corners everywhere: the editorial, watch-boutique look is built from straight edges and hairlines.
 * The names stay so a component says what it is (a chip, a card, a pill), and one edit here changes the lot.
 * Circles (dots, avatars, rings) set their own radius and are unaffected.
 */
export const Radius = {
  chip: 0,
  card: 0,
  panel: 0,
  pill: 0,
} as const;

/** No drop shadows: depth comes from hairlines and from full-bleed black panels instead. */
export const Shadows = {
  card: { shadowOpacity: 0, shadowRadius: 0, elevation: 0 },
  raised: { shadowOpacity: 0, shadowRadius: 0, elevation: 0 },
} as const;

export const Fonts = Platform.select({
  ios: {
    sans: 'system-ui',
    serif: 'ui-serif',
    rounded: 'ui-rounded',
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
});

/**
 * Family names registered by `useBrandFonts`: Montserrat ExtraBold, Bold and SemiBold, and Newsreader italic.
 * Each weight is its own font family, so `fontWeight` is deliberately left unset next to them (a weight would
 * make Android look for a face that does not exist).
 */
export const DISPLAY_FONT = 'Montserrat_800ExtraBold';
export const HEADING_FONT = 'Montserrat_700Bold';
export const LABEL_FONT = 'Montserrat_600SemiBold';
export const SERIF_FONT = 'Newsreader_400Regular_Italic';

/** Shared text treatments. */
export const Typography = {
  /** Montserrat ExtraBold, uppercase and tracked, for screen titles and hero figures. */
  display: { fontFamily: DISPLAY_FONT, letterSpacing: 1.2, textTransform: 'uppercase' },
  /** Montserrat Bold for card titles and figures. Mixed case; uppercase it where the layout allows. */
  heading: { fontFamily: HEADING_FONT, letterSpacing: 0.3 },
  /** Fixed-width digits so columns of figures never jitter or truncate differently. */
  tabular: { fontVariant: ['tabular-nums'] },
  /** Model codes and serial numbers. */
  mono: { fontFamily: Fonts.mono, fontVariant: ['tabular-nums'] },
  /** Tiny uppercase caption: tracked-out Montserrat SemiBold. */
  micro: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1.6, textTransform: 'uppercase' },
  /** Montserrat SemiBold for buttons, tabs and field labels: uppercase, tracked, small. */
  label: { fontFamily: LABEL_FONT, fontSize: 12, letterSpacing: 1.4, textTransform: 'uppercase' },
  /** Newsreader italic for editorial asides, such as the line above a headline. */
  serif: { fontFamily: SERIF_FONT, fontSize: 16, letterSpacing: 0 },
} satisfies Record<string, TextStyle>;
