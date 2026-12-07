/**
 * Every setting that comes from outside the code. Values are read from `EXPO_PUBLIC_*` variables, which Expo
 * inlines at build time (put them in `.env` for local runs and in EAS environment variables for builds).
 * A missing value is `undefined`, and the feature behind it switches itself off instead of failing.
 *
 * Each variable must be written out in full here: Expo only inlines literal `process.env.EXPO_PUBLIC_X` reads.
 */
export function clean(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  // The placeholders from `.env.example` count as "not set", so copying it unedited does not point the app at a fake project.
  if (!trimmed || trimmed === 'https://your-project.supabase.co' || trimmed === 'your-anon-key') return undefined;
  return trimmed;
}

export const ENV = {
  /** Supabase project URL, like https://abcd1234.supabase.co */
  supabaseUrl: clean(process.env.EXPO_PUBLIC_SUPABASE_URL),
  /** Supabase publishable key (or the legacy anon key). Safe to ship: row level security protects the data. */
  supabaseKey: clean(process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY) ?? clean(process.env.EXPO_PUBLIC_SUPABASE_KEY),
  /** RevenueCat public SDK keys, one per store. */
  revenueCatIosKey: clean(process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY),
  revenueCatAndroidKey: clean(process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY),
  /** Shown in Settings; the stores require a privacy policy and a way to reach support. */
  privacyUrl: clean(process.env.EXPO_PUBLIC_PRIVACY_URL),
  termsUrl: clean(process.env.EXPO_PUBLIC_TERMS_URL),
  supportEmail: clean(process.env.EXPO_PUBLIC_SUPPORT_EMAIL),
  /** Numeric App Store id. When it is set, household invites link to that listing. */
  appStoreId: clean(process.env.EXPO_PUBLIC_APP_STORE_ID),
  /** https origin that serves public/invite.html. Crew invites use https://regista.app when this is empty. */
  inviteOrigin: clean(process.env.EXPO_PUBLIC_INVITE_ORIGIN),
} as const;

export const isSupabaseConfigured = ENV.supabaseUrl !== undefined && ENV.supabaseKey !== undefined;
