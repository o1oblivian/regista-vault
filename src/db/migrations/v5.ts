/**
 * v5: issued dossiers. One row each time an Insurance Dossier is generated, so the QR code printed on it can
 * later be checked against this device's own record. No foreign key on purpose: a dossier that was issued
 * for an item stays verifiable even after the item is deleted.
 */
export const MIGRATION_V5 = `
CREATE TABLE IF NOT EXISTS dossiers (
  id                TEXT PRIMARY KEY,
  asset_id          TEXT    NOT NULL,
  asset_name        TEXT    NOT NULL,
  verification_hash TEXT    NOT NULL,
  issued_at         INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_dossiers_asset ON dossiers (asset_id, issued_at);
`;
