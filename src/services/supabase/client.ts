import 'react-native-url-polyfill/auto';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

import { ENV } from '@/config/env';
import { optionalModule } from '@/lib/optionalModule';

import { chunked, secureWithLegacy, type KeyValueStore } from './authStorage';

// Loaded lazily so a binary without the native storage module degrades to "stay signed in until restart".
const getAsyncStorage = optionalModule(
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  () => (require('@react-native-async-storage/async-storage') as { default: KeyValueStore }).default
);

type SecureStoreModule = {
  getItemAsync: (key: string, options?: object) => Promise<string | null>;
  setItemAsync: (key: string, value: string, options?: object) => Promise<void>;
  deleteItemAsync: (key: string, options?: object) => Promise<void>;
  AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: number;
};

const getSecureStore = optionalModule(
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  () => require('expo-secure-store') as SecureStoreModule
);

/**
 * The session lives in the Keychain / Keystore. "This device only" keeps it out of device backups and transfers,
 * and "after first unlock" lets a background check still read it while the phone is locked.
 */
function createSessionStorage(): KeyValueStore | undefined {
  const legacy = getAsyncStorage() ?? undefined;
  const secureStore = Platform.OS === 'web' ? null : getSecureStore();
  if (!secureStore) return legacy;

  const options = { keychainAccessible: secureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };
  const secure = chunked({
    getItem: (key) => secureStore.getItemAsync(key, options),
    setItem: (key, value) => secureStore.setItemAsync(key, value, options),
    removeItem: (key) => secureStore.deleteItemAsync(key, options),
  });
  return legacy ? secureWithLegacy(secure, legacy) : secure;
}

let client: SupabaseClient | null | undefined;

/** The Supabase client, or null when the project URL and key have not been provided. */
export function getSupabase(): SupabaseClient | null {
  if (client !== undefined) return client;
  if (!ENV.supabaseUrl || !ENV.supabaseKey) {
    client = null;
    return client;
  }

  const storage = createSessionStorage();
  client = createClient(ENV.supabaseUrl, ENV.supabaseKey, {
    auth: {
      storage,
      persistSession: storage !== undefined,
      autoRefreshToken: true,
      detectSessionInUrl: false,
    },
  });

  // Token refresh only runs while the app is in the foreground.
  const supabase = client;
  AppState.addEventListener('change', (state) => {
    if (state === 'active') void supabase.auth.startAutoRefresh();
    else void supabase.auth.stopAutoRefresh();
  });
  void supabase.auth.startAutoRefresh();

  return client;
}
