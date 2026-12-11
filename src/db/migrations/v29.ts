/**
 * v29: regional tax and claim tracking.
 * `tax_claimable` is the owner's own mark that they intend to claim the item as a business or work expense
 * (0 until they say so). `tax_region` is the currency code of the country whose tax applies, when the owner
 * overrides the one that follows the item's currency; null means "follow the currency". The tax amount and
 * business-use percentage stay in `gst_cents` and `work_use_pct`. Nothing here is calculated or assessed.
 */
export const MIGRATION_V29 = `
ALTER TABLE assets ADD COLUMN tax_claimable INTEGER NOT NULL DEFAULT 0 CHECK (tax_claimable IN (0, 1));
ALTER TABLE assets ADD COLUMN tax_region TEXT;
`;
