import type { ThemePalette } from './themeTypes';

/**
 * Noir: the dark scheme. True black canvas, near-black panels with graphite hairlines, white type and a
 * white primary action. Signal red is reserved for danger and the one short rule under a headline.
 */
export const darkPalette: ThemePalette = {
  text: '#FFFFFF',
  textSecondary: '#B8B8B8',
  textMuted: '#808080',

  background: '#000000',
  backgroundElement: '#0D0D0D',
  backgroundSelected: '#1A1A1A',

  backgroundSheet: '#0D0D0D',
  backgroundSheetRow: '#1A1A1A',
  backgroundSheetIcon: '#262626',
  sheetHandle: '#404040',
  sheetSurface: 'rgba(13,13,13,0.94)',

  border: '#2B2B2B',
  borderSubtle: '#1D1D1D',

  accent: '#FFFFFF',
  brand: '#FFFFFF',
  onBrand: '#000000',
  inverse: '#FFFFFF',
  onInverse: '#000000',

  danger: '#FF5A5F',
  warning: '#D4A84B',
  success: '#FFFFFF',

  scrim: 'rgba(0,0,0,0.7)',
  vignette: 'rgba(0,0,0,0.5)',
  shadow: '#000000',
  onMedia: '#FFFFFF',
  mediaOverlay: 'rgba(0,0,0,0.55)',
  darkroom: '#050505',
  darkroomRaised: 'rgba(255,255,255,0.10)',

  tones: {
    accent: {
      foreground: '#B8B8B8',
      background: '#1A1A1A',
      border: '#2B2B2B',
    },
    // Success and warning stay monochrome on purpose: only danger carries a colour.
    success: {
      foreground: '#FFFFFF',
      background: '#1A1A1A',
      border: '#2B2B2B',
    },
    warning: {
      foreground: '#D4A84B',
      background: '#1A1A1A',
      border: 'rgba(212,168,75,0.45)',
    },
    danger: {
      foreground: '#FF7A7E',
      background: '#1A1A1A',
      border: 'rgba(255,90,95,0.5)',
    },
  },

  categories: {
    footwear: '#FFFFFF',
    bags: '#F0F0F0',
    accessories: '#E9E9E9',
    watches: '#E1E1E1',
    jewellery: '#D2D2D2',
    tech: '#C3C3C3',
    electronics: '#BCBCBC',
    cameras: '#B4B4B4',
    audio: '#A5A5A5',
    machinery: '#969696',
    cars: '#8F8F8F',
    garden: '#848484',
    safety: '#7A7A7A',
    appliances: '#878787',
    mobility: '#787878',
    fitness: '#696969',
    gaming: '#5C5C5C',
    outdoor: '#505050',
    instruments: '#454545',
    eyewear: '#3B3B3B',
    furniture: '#323232',
    fragrance: '#2C2C2C',
    apparel: '#262626',
    collectibles: '#202020',
    wine: '#1A1A1A',
    it: '#F0F0F0',
    plant: '#E1E1E1',
    trades: '#D3D3D3',
    vehicles: '#C4C4C4',
    fitout: '#B6B6B6',
    hospitality: '#A7A7A7',
    retail: '#989898',
    studio: '#8A8A8A',
    warehouse: '#7B7B7B',
    security: '#6C6C6C',
    grounds: '#787878',
    facility: '#5E5E5E',
    clinical: '#4F4F4F',
    telecom: '#414141',
    testing: '#323232',
  },
};

/**
 * Heritage: the light scheme. An ivory canvas, square panels drawn with warm hairlines, navy type and
 * a navy primary action. Signal red is reserved for danger and the one short rule under a headline.
 */
export const lightPalette: ThemePalette = {
  text: '#041E42',
  textSecondary: '#2C3E55',
  textMuted: '#5C6B7A',

  background: '#F7F4EE',
  backgroundElement: '#FBF9F5',
  backgroundSelected: '#EFEAE2',

  backgroundSheet: '#FBF9F5',
  backgroundSheetRow: '#EFEAE2',
  backgroundSheetIcon: '#E6E0D6',
  sheetHandle: '#C9C1B4',
  sheetSurface: 'rgba(251,249,245,0.96)',

  border: '#DDD6CB',
  borderSubtle: '#EBE6DD',

  accent: '#041E42',
  brand: '#041E42',
  onBrand: '#FFFFFF',
  inverse: '#041E42',
  onInverse: '#FFFFFF',

  danger: '#C8102E',
  warning: '#8A6200',
  success: '#041E42',

  scrim: 'rgba(4,30,66,0.5)',
  vignette: 'rgba(4,30,66,0.18)',
  shadow: '#041E42',
  onMedia: '#FFFFFF',
  mediaOverlay: 'rgba(0,0,0,0.55)',
  darkroom: '#050505',
  darkroomRaised: 'rgba(255,255,255,0.10)',

  tones: {
    accent: {
      foreground: '#2C3E55',
      background: '#EFEAE2',
      border: '#DDD6CB',
    },
    // Success and warning stay quiet on purpose: only danger carries a colour.
    success: {
      foreground: '#041E42',
      background: '#EFEAE2',
      border: '#DDD6CB',
    },
    warning: {
      foreground: '#8A6200',
      background: '#EFEAE2',
      border: 'rgba(138,98,0,0.38)',
    },
    danger: {
      foreground: '#C8102E',
      background: '#EFEAE2',
      border: 'rgba(200,16,46,0.38)',
    },
  },

  categories: {
    footwear: '#041E42',
    bags: '#0C2A52',
    accessories: '#14345C',
    watches: '#1C3E66',
    jewellery: '#2A4C74',
    tech: '#385A82',
    electronics: '#40628A',
    cameras: '#486A90',
    audio: '#587898',
    machinery: '#6886A4',
    cars: '#708CA8',
    garden: '#7892AC',
    safety: '#8098B0',
    appliances: '#7892AC',
    mobility: '#8AA0B6',
    fitness: '#9AADC0',
    gaming: '#A8B8C8',
    outdoor: '#B4C2D0',
    instruments: '#BCC8D4',
    eyewear: '#C4CED8',
    furniture: '#CCD4DC',
    fragrance: '#0A2448',
    apparel: '#18385E',
    collectibles: '#26466C',
    wine: '#34547A',
    it: '#082244',
    plant: '#14345C',
    trades: '#204068',
    vehicles: '#2C4C74',
    fitout: '#385880',
    hospitality: '#44648A',
    retail: '#507094',
    studio: '#5C7C9E',
    warehouse: '#6888A6',
    security: '#7494B0',
    grounds: '#7090AC',
    facility: '#88A4BC',
    clinical: '#98B0C4',
    telecom: '#A8BCCE',
    testing: '#B8C8D6',
  },
};

/** The signal red used for the short rule under headlines and for "New" style tags. */
export const SIGNAL_RED = '#E3272D';

/**
 * Gilt: the crest's gold, used inside the app only where provenance and luxury are the subject. `dark` is the
 * crest's own #C9A24B, bright on black. `light` is its deep tone #8A6A22, which holds 4.5:1 against white.
 */
export const GILT = { dark: '#C9A24B', light: '#8A6A22' } as const;

/**
 * Colors for a printed record pack. A PDF never follows the app's light or dark theme.
 * The insurer pack is ink on white with a seal-red accent. `bar`, `ruleStrong` and `frame` use that
 * same ink, so the header rule, section rules and serial plate stay as they are.
 */
export const DOSSIER_COLORS = {
  paper: '#FFFFFF',
  ink: '#0B0B0C',
  inkSoft: '#4A4A4F',
  inkMuted: '#8A8A90',
  rule: '#D8D8DC',
  panel: '#F5F5F6',
  accent: '#B3242B',
  verified: '#0F6B4A',
  verifiedFill: '#E6F3EE',
  warning: '#9A6200',
  warningFill: '#FBF1DC',
  bar: '#0B0B0C',
  ruleStrong: '#0B0B0C',
  frame: '#0B0B0C',
} as const;

/**
 * The buyer record pack, same page with a light pink accent so it is distinct from the insurer pack.
 * Fills stay blush (`#FDF2F8`, `#FCE7F3`). Rules use a slightly stronger blush so a hairline still
 * shows on paper. Body text is charcoal (`#1F2937`) and the accent is deep rose (`#831843`).
 */
export const BUYER_DOSSIER_COLORS = {
  paper: '#FFFFFF',
  ink: '#1F2937',
  inkSoft: '#374151',
  inkMuted: '#6B7280',
  rule: '#FBCFE8',
  panel: '#FDF2F8',
  accent: '#831843',
  verified: '#831843',
  verifiedFill: '#FCE7F3',
  warning: '#831843',
  warningFill: '#FCE7F3',
  bar: '#F9A8D4',
  ruleStrong: '#F9A8D4',
  frame: '#831843',
} as const;

export type DossierPalette = { [K in keyof typeof DOSSIER_COLORS]: string };
