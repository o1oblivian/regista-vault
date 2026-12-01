import { Montserrat_600SemiBold, Montserrat_700Bold, Montserrat_800ExtraBold } from '@expo-google-fonts/montserrat';
import { Newsreader_400Regular_Italic } from '@expo-google-fonts/newsreader';
import { useFonts } from 'expo-font';

import { DISPLAY_FONT, HEADING_FONT, LABEL_FONT, SERIF_FONT } from './tokens';

/**
 * Loads the brand fonts: Montserrat (a free geometric sans in the spirit of Gotham) for headlines and
 * labels, and Newsreader italic for the editorial asides. Resolves to true once they are ready, or once
 * loading has failed: text then falls back to the system font rather than holding the app on the splash screen.
 */
export function useBrandFonts(): boolean {
  const [loaded, error] = useFonts({
    [DISPLAY_FONT]: Montserrat_800ExtraBold,
    [HEADING_FONT]: Montserrat_700Bold,
    [LABEL_FONT]: Montserrat_600SemiBold,
    [SERIF_FONT]: Newsreader_400Regular_Italic,
  });
  return loaded || error !== null;
}
