/**
 * v9: what kind of thing an item is.
 *
 * `item_type` holds the id of an entry in the registry ("fridge", "biz-generator"). It is optional: items
 * added before this migration, or by hand without picking a type, keep it null and are grouped by their
 * broad category instead. `category` is unchanged and still drives charts and the older filters.
 */
export const MIGRATION_V9 = `
ALTER TABLE assets ADD COLUMN item_type TEXT;
CREATE INDEX idx_assets_item_type ON assets (item_type);
`;
