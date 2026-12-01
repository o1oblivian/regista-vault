/**
 * v4: subscriptions and entitlements. One row per plan the user has chosen; at most one is active.
 * Dates are ISO `YYYY-MM-DD` TEXT and prices are AUD in whole dollars and cents.
 */
export const MIGRATION_V4 = `
CREATE TABLE IF NOT EXISTS subscriptions (
  id               TEXT PRIMARY KEY,
  tier_id          TEXT    NOT NULL,
  name             TEXT    NOT NULL,
  price_aud        REAL    NOT NULL,
  billing_interval TEXT    NOT NULL DEFAULT 'monthly',
  max_screens      INTEGER NOT NULL,
  is_active        INTEGER NOT NULL DEFAULT 1,
  started_at       TEXT    NOT NULL,
  renews_at        TEXT    NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_subscriptions_active ON subscriptions (is_active, started_at);
`;
