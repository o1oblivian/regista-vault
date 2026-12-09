/**
 * v26: an optional second name for an item.
 *
 * The primary name stays `name`. This is another name the same product goes by (a shop title, a short name).
 * Empty means none was entered. The matching server column is added in supabase/migrations/0009_asset_second_name.sql.
 */
export const MIGRATION_V26 = `
ALTER TABLE assets ADD COLUMN second_name TEXT NOT NULL DEFAULT '';
`;
