/**
 * v31: the time of day a next service is due.
 *
 * The date already lived on the item and on its pending service. The clock time did not, so a reminder could
 * only fire at the default time of day. Both columns are optional: a row from before this migration, or one
 * that never chose a time, still means 9:00 AM.
 */
export const MIGRATION_V31 = `
ALTER TABLE assets ADD COLUMN next_service_time TEXT;
ALTER TABLE maintenance_records ADD COLUMN due_time TEXT;
`;
