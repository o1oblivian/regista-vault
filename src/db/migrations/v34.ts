/**
 * v34: who did a service, the receipt for that visit, and how often that task repeats.
 *
 * The date, time, cost and notes were already on the row. A provider and a receipt belong to the visit, not to the
 * item, so they live here. `interval_days` is this task's own gap (routine service, calibration or inspection).
 * A row from before this migration leaves all three empty and still means what it meant.
 */
export const MIGRATION_V34 = `
ALTER TABLE maintenance_records ADD COLUMN provider TEXT;
ALTER TABLE maintenance_records ADD COLUMN receipt_uri TEXT;
ALTER TABLE maintenance_records ADD COLUMN interval_days INTEGER;
`;
