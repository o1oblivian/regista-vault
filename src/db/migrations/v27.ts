/**
 * v27: a marketplace listing and, once it sells, the sale.
 *
 * Empty `listing_status` means the item was never listed. `listed` is waiting on a sold check-in.
 * `sold` stays in the portfolio with its receipt and dossier, and leaves the owned totals.
 * Times are epoch milliseconds. The matching server columns are in supabase/migrations/0010_asset_sale.sql.
 */
export const MIGRATION_V27 = `
ALTER TABLE assets ADD COLUMN listed_at INTEGER;
ALTER TABLE assets ADD COLUMN listed_platform TEXT NOT NULL DEFAULT '';
ALTER TABLE assets ADD COLUMN listed_price_cents INTEGER;
ALTER TABLE assets ADD COLUMN listing_status TEXT NOT NULL DEFAULT '';
ALTER TABLE assets ADD COLUMN listing_check_at INTEGER;
ALTER TABLE assets ADD COLUMN sold_at INTEGER;
ALTER TABLE assets ADD COLUMN sold_price_cents INTEGER;
ALTER TABLE assets ADD COLUMN sold_platform TEXT NOT NULL DEFAULT '';
`;
