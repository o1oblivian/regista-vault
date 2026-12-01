/**
 * v10: how the owner files an item in their own records.
 *
 * `tax_class` is the owner's own label for a record: work, personal or collectible. It is a filing aid for
 * collating records, not a tax classification. It stays NULL until the owner chooses one, because the app
 * never decides it for them. `work_use_pct` is the share of use the owner recorded for a work item, 1 to 100.
 */
export const MIGRATION_V10 = `
ALTER TABLE assets ADD COLUMN tax_class TEXT CHECK (tax_class IN ('work', 'personal', 'collectible'));
ALTER TABLE assets ADD COLUMN work_use_pct INTEGER NOT NULL DEFAULT 100 CHECK (work_use_pct BETWEEN 1 AND 100);
CREATE INDEX idx_assets_tax_class ON assets (tax_class);
`;
