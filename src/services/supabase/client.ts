import 'react-native-url-polyfill/auto';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AppState } from 'react-native';

import { ENV } from '@/config/env';
import { optionalModule } from '@/lib/optionalModule';

type Storage = {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
  removeItem: (key: string) => Promise<void>;
};

// Loaded lazily so a binary without the native storage module degrades to "stay signed in until restart".
const getAsyncStorage = optionalModule(
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  () => (require('@react-native-async-storage/async-storage') as { default: Storage }).default
);

let client: SupabaseClient | null | undefined;

/** The Supabase client, or null when the project URL and key have not been provided. */
export function getSupabase(): SupabaseClient | null {
  if (client !== undefined) return client;
  if (!ENV.supabaseUrl || !ENV.supabaseKey) {
    client = null;
    return client;
  }

  const storage = getAsyncStorage() ?? undefined;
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
