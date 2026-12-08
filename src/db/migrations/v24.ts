/**
 * v24: what an item would cost to replace, and what it is worth today, as the owner states them for a claim.
 *
 * Both are nullable whole-cent amounts in the item's own currency (`assets.currency`). They are the owner's figures:
 * Regista never fills them in. A claim export shows an estimate (clearly marked) only when the owner left them blank.
 */
export const MIGRATION_V24 = `
ALTER TABLE assets ADD COLUMN replacement_value_cents INTEGER
  CHECK (replacement_value_cents IS NULL OR replacement_value_cents >= 0);
ALTER TABLE assets ADD COLUMN acv_cents INTEGER
  CHECK (acv_cents IS NULL OR acv_cents >= 0);
`;
