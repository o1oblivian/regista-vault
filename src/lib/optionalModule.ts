/**
 * Wraps a `require` of a native-backed library so a missing native module becomes `null` instead of a crash.
 *
 * Importing such a library at the top of a file throws while the app is still loading if the running
 * binary (an older Expo Go, a build made before the library was added) does not contain its native part.
 * That takes down the whole app. Loading it lazily lets the one feature degrade and the rest keep working.
 *
 * The result is remembered, so the library is only ever loaded once.
 */
export function optionalModule<T>(load: () => T): () => T | null {
  let loaded = false;
  let value: T | null = null;

  return () => {
    if (!loaded) {
      loaded = true;
      try {
        value = load();
      } catch {
        value = null;
      }
    }
    return value;
  };
}
