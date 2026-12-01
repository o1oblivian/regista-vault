/**
 * v17: a fourth filing label, "School / Kids".
 *
 * `tax_class` has a CHECK that only allows work, personal and collectible, and SQLite cannot change a CHECK
 * without rebuilding the table. So the label moves to a new column, `filed_as`, that also allows `school`.
 * Existing labels are copied across; `tax_class` is left in place, unused, so nothing is rebuilt or lost.
 */
export const MIGRATION_V17 = `
ALTER TABLE assets ADD COLUMN filed_as TEXT CHECK (filed_as IN ('work', 'personal', 'collectible', 'school'));
UPDATE assets SET filed_as = tax_class WHERE tax_class IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_assets_filed_as ON assets (filed_as);
`;
