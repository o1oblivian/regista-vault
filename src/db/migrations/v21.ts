/**
 * v21: a plan belongs to the account that chose it. Existing rows have no owner and stay hidden,
 * so a second account on the same phone does not inherit the first account's plan.
 */
export const MIGRATION_V21 = `
ALTER TABLE subscriptions ADD COLUMN owner_id TEXT;
CREATE INDEX IF NOT EXISTS idx_subscriptions_owner ON subscriptions (owner_id, is_active);
`;
