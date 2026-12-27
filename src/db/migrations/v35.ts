/**
 * v35: accessories linked to the main item they belong to.
 *
 * An accessory stays its own item with its own receipt, warranty and service history. It only points at the main item
 * through `parent_asset_id`; the main item has no list to keep in step, and a plain column (no self foreign key) keeps
 * bin purge, backup restore and sync simple. Null means standalone. Deleting a main item clears this on its
 * accessories instead of deleting them.
 */
export const MIGRATION_V35 = `
ALTER TABLE assets ADD COLUMN parent_asset_id TEXT;
CREATE INDEX IF NOT EXISTS idx_assets_parent ON assets (parent_asset_id);
`;
