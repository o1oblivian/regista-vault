/**
 * v3: a tiny key/value table for one-time app state, such as "the sample
 * collection has already been offered", so deleting every item never re-seeds.
 */
export const MIGRATION_V3 = `
CREATE TABLE app_meta (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`;
