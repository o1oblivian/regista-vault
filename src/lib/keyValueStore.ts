import { Platform } from 'react-native';

/** The two calls the app needs: a few small settings that must be readable before the first frame is drawn. */
export interface SyncKeyValueStore {
  getItemSync(key: string): string | null;
  setItemSync(key: string, value: string): void;
}

/**
 * Where those settings (the theme, the saved reminder record) live. On a phone it is expo-sqlite's key-value store.
 * In a browser it is `localStorage`: the key-value store opens a second database beside the app's own, and the
 * browser build of expo-sqlite cannot do that. Its synchronous open fails, and the two opens racing over the same
 * file pool make the page fail to start on every reload after the first.
 */
function createKeyValueStore(): SyncKeyValueStore {
  if (Platform.OS === 'web') {
    return {
      getItemSync: (key) => globalThis.localStorage?.getItem(key) ?? null,
      setItemSync: (key, value) => globalThis.localStorage?.setItem(key, value),
    };
  }
  return (require('expo-sqlite/kv-store') as typeof import('expo-sqlite/kv-store')).default;
}

export const keyValueStore = createKeyValueStore();
