/**
 * v19: how the price sits with the tax on the receipt.
 * Null until the owner chooses. `included`, `extra`, or `hidden`. The amount, when they type one, stays in gst_cents.
 */
export const MIGRATION_V19 = `
ALTER TABLE assets ADD COLUMN price_tax TEXT;
`;
