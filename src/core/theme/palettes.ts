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
    facility: '#5E5E5E',
    clinical: '#4F4F4F',
    telecom: '#414141',
    testing: '#323232',
  },
};

/**
 * Boutique: the default scheme. A white canvas, square white panels drawn with hairlines, true-black type and
 * a black primary action, in the manner of a watchmaker's website. Signal red is reserved for danger and the
 * one short rule under a headline.
 */
export const lightPalette: ThemePalette = {
  text: '#000000',
  textSecondary: '#3A3A3A',
  textMuted: '#6B6B6B',

  background: '#FFFFFF',
  backgroundElement: '#FFFFFF',
  backgroundSelected: '#F2F2F2',

  backgroundSheet: '#FFFFFF',
  backgroundSheetRow: '#F2F2F2',
  backgroundSheetIcon: '#E8E8E8',
  sheetHandle: '#CFCFCF',
  sheetSurface: 'rgba(255,255,255,0.96)',

  border: '#D9D9D9',
  borderSubtle: '#EBEBEB',

  accent: '#000000',
  brand: '#000000',
  onBrand: '#FFFFFF',
  inverse: '#000000',
  onInverse: '#FFFFFF',

  danger: '#C8102E',
  warning: '#8A6200',
  success: '#000000',

  scrim: 'rgba(0,0,0,0.5)',
  vignette: 'rgba(0,0,0,0.18)',
  shadow: '#000000',
  onMedia: '#FFFFFF',
  mediaOverlay: 'rgba(0,0,0,0.55)',
  darkroom: '#050505',
  darkroomRaised: 'rgba(255,255,255,0.10)',

  tones: {
    accent: {
      foreground: '#3A3A3A',
      background: '#F2F2F2',
      border: '#D9D9D9',
    },
    // Success and warning stay monochrome on purpose: only danger carries a colour.
    success: {
      foreground: '#000000',
      background: '#F2F2F2',
      border: '#D9D9D9',
    },
    warning: {
      foreground: '#8A6200',
      background: '#F2F2F2',
      border: 'rgba(138,98,0,0.38)',
    },
    danger: {
      foreground: '#C8102E',
      background: '#F2F2F2',
      border: 'rgba(200,16,46,0.38)',
    },
  },

  categories: {
    footwear: '#000000',
    bags: '#121212',
    accessories: '#1B1B1B',
    watches: '#242424',
    jewellery: '#363636',
    tech: '#484848',
    electronics: '#515151',
    cameras: '#5A5A5A',
    audio: '#6C6C6C',
    machinery: '#7E7E7E',
    appliances: '#909090',
    mobility: '#A2A2A2',
    fitness: '#B4B4B4',
    gaming: '#C2C2C2',
    outdoor: '#CDCDCD',
    instruments: '#D6D6D6',
    eyewear: '#DEDEDE',
    furniture: '#E6E6E6',
    fragrance: '#111111',
    apparel: '#222222',
    collectibles: '#333333',
    wine: '#444444',
    it: '#0A0A0A',
    plant: '#1B1B1B',
    trades: '#2B2B2B',
    vehicles: '#3C3C3C',
    fitout: '#4C4C4C',
    hospitality: '#5D5D5D',
    retail: '#6D6D6D',
    studio: '#7E7E7E',
    warehouse: '#8E8E8E',
    security: '#9F9F9F',
    facility: '#AFAFAF',
    clinical: '#C0C0C0',
    telecom: '#D0D0D0',
    testing: '#E1E1E1',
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
 * Colors for the printed Insurance Dossier. A PDF is a fixed paper document, so it never follows the
 * app's light or dark theme: it is always ink on white, with a single seal-red accent.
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
} as const;
