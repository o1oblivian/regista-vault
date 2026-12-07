/**
 * v23: what an account chose during setup, kept on its profile row next to `onboarding_completed`.
 *
 * All four columns are nullable: a row made before this, or by an account that skipped the plan, simply has none.
 * Values match the Supabase `profiles` table, so a row can be copied either way without translating.
 */
export const MIGRATION_V23 = `
ALTER TABLE profiles ADD COLUMN account_type TEXT
  CHECK (account_type IS NULL OR account_type IN ('residential', 'commercial'));
ALTER TABLE profiles ADD COLUMN commercial_trade TEXT;
ALTER TABLE profiles ADD COLUMN crew_tier TEXT
  CHECK (crew_tier IS NULL OR crew_tier IN ('solo', 'crew'));
ALTER TABLE profiles ADD COLUMN plan_tier TEXT
  CHECK (plan_tier IS NULL OR plan_tier IN ('residential_solo', 'residential_duo', 'commercial_solo', 'commercial_fleet'));
`;
