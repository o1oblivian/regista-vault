/**
 * v2: unified passport schema, with string ids, rich media, specs and
 * maintenance records linked to assets.
 *
 * The v1 tables were never written to, so they are dropped (children first)
 * rather than migrated. Conventions:
 * - Money is INTEGER minor units (cents); the app converts at the repository edge.
 * - Calendar dates are ISO `YYYY-MM-DD` TEXT; timestamps are epoch milliseconds.
 * - Media columns hold `file://` URIs inside the app's document directory.
 */
export const MIGRATION_V2 = `
DROP TABLE IF EXISTS documents;
DROP TABLE IF EXISTS maintenance_logs;
DROP TABLE IF EXISTS maintenance_tasks;
DROP TABLE IF EXISTS consumables;
DROP TABLE IF EXISTS assets;

CREATE TABLE assets (
  id                        TEXT PRIMARY KEY,
  name                      TEXT    NOT NULL,
  brand                     TEXT    NOT NULL,
  model_number              TEXT    NOT NULL,
  category                  TEXT    NOT NULL
                            CHECK (category IN ('electronics', 'appliances', 'watches', 'bags', 'tools')),
  serial_number             TEXT,
  purchase_price_cents      INTEGER NOT NULL CHECK (purchase_price_cents >= 0),
  currency                  TEXT    NOT NULL DEFAULT 'AUD',
  purchase_date             TEXT    NOT NULL,
  warranty_end_date         TEXT    NOT NULL,
  warranty_provider         TEXT,
  photo_uri                 TEXT    NOT NULL,
  receipt_uri               TEXT,
  location                  TEXT    NOT NULL,
  status                    TEXT    NOT NULL DEFAULT 'unverified'
                            CHECK (status IN ('verified', 'partial', 'unverified')),
  specs_json                TEXT    NOT NULL DEFAULT '{}',
  maintenance_interval_days INTEGER CHECK (maintenance_interval_days IS NULL OR maintenance_interval_days > 0),
  next_service_date         TEXT,
  service_notes             TEXT,
  created_at                INTEGER NOT NULL,
  updated_at                INTEGER NOT NULL
);
CREATE INDEX idx_assets_category     ON assets (category);
CREATE INDEX idx_assets_next_service ON assets (next_service_date);

CREATE TABLE maintenance_records (
  id             TEXT PRIMARY KEY,
  asset_id       TEXT    NOT NULL REFERENCES assets (id) ON DELETE CASCADE,
  title          TEXT    NOT NULL,
  due_date       TEXT    NOT NULL,
  completed_date TEXT,
  cost_cents     INTEGER CHECK (cost_cents IS NULL OR cost_cents >= 0),
  notes          TEXT,
  created_at     INTEGER NOT NULL
);
CREATE INDEX idx_maintenance_asset   ON maintenance_records (asset_id);
CREATE INDEX idx_maintenance_pending ON maintenance_records (due_date) WHERE completed_date IS NULL;

CREATE TABLE documents (
  id         TEXT PRIMARY KEY,
  asset_id   TEXT    REFERENCES assets (id) ON DELETE CASCADE,
  kind       TEXT    NOT NULL DEFAULT 'other'
             CHECK (kind IN ('receipt', 'warranty', 'manual', 'insurance', 'other')),
  title      TEXT    NOT NULL,
  file_uri   TEXT    NOT NULL,
  mime_type  TEXT,
  size_bytes INTEGER CHECK (size_bytes IS NULL OR size_bytes >= 0),
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_documents_asset ON documents (asset_id);
CREATE INDEX idx_documents_kind  ON documents (kind);
`;
