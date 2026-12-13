import { File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

import { isInsideFolder } from './tempFilePath';

/**
 * Deletes temporary pictures from the cache once they have been read. The scanner takes a full-size photo every few
 * seconds while it looks for a label, and the camera never removes them. Only files inside the cache folder are
 * touched, and a file that is already gone, or cannot be removed, is no error: this is housekeeping.
 */
export function discardTemp(...uris: (string | undefined)[]): void {
  // The browser has no file system: no picture was written there, and asking for its cache folder throws.
  if (Platform.OS === 'web') return;
  const cache = Paths.cache.uri;
  for (const uri of new Set(uris)) {
    if (!uri || !isInsideFolder(uri, cache)) continue;
    try {
      const file = new File(uri);
      if (file.exists) file.delete();
    } catch {
      // A picture that stays in the cache is cleared with it by the system.
    }
  }
}
