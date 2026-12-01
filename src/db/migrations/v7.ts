/**
 * v7: where an item was bought, a bin for deleted items, and a Furniture category.
 *
 * - `store`: the shop or seller, free text and optional.
 * - `deleted_at`: set when an item is moved to the bin and cleared when it is restored. A null value means the
 *   item is live. Every screen query filters on it; the row, its documents and its files stay put until the
 *   item is deleted for good.
 * - The category CHECK is widened to allow 'furniture'. SQLite cannot alter a CHECK, so `assets` is rebuilt
 *   with the standard copy-and-rename sequence. Its indexes and triggers go with the old table and are
 *   recreated here. `runMigrations` turns foreign keys off around this migration, so the children
 *   (`maintenance_records`, `documents`) keep pointing at `assets` and none of their rows are touched.
 */
export const MIGRATION_V7 = `
CREATE TABLE assets_v7 (
  id                        TEXT PRIMARY KEY,
  name                      TEXT    NOT NULL,
  brand                     TEXT    NOT NULL,
  model_number              TEXT    NOT NULL,
  category                  TEXT    NOT NULL
                            CHECK (category IN ('electronics', 'appliances', 'watches', 'bags', 'tools', 'furniture')),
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
  updated_at                INTEGER NOT NULL,
  store                     TEXT,
  deleted_at                INTEGER
);

INSERT INTO assets_v7 (
  id, name, brand, model_number, category, serial_number, purchase_price_cents, currency, purchase_date,
  warranty_end_date, warranty_provider, photo_uri, receipt_uri, location, status, specs_json,
  maintenance_interval_days, next_service_date, service_notes, created_at, updated_at
)
SELECT
  id, name, brand, model_number, category, serial_number, purchase_price_cents, currency, purchase_date,
  warranty_end_date, warranty_provider, photo_uri, receipt_uri, location, status, specs_json,
  maintenance_interval_days, next_service_date, service_notes, created_at, updated_at
FROM assets;

DROP TABLE assets;
ALTER TABLE assets_v7 RENAME TO assets;

CREATE INDEX idx_assets_category     ON assets (category);
CREATE INDEX idx_assets_next_service ON assets (next_service_date);
CREATE INDEX idx_assets_deleted      ON assets (deleted_at);

CREATE TRIGGER trg_assets_touch AFTER UPDATE ON assets
WHEN NEW.updated_at = OLD.updated_at
BEGIN
  UPDATE assets SET updated_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000 WHERE id = NEW.id;
END;

CREATE TRIGGER trg_assets_tombstone AFTER DELETE ON assets
BEGIN
  INSERT OR REPLACE INTO deleted_records (table_name, record_id, deleted_at)
  VALUES ('assets', OLD.id, CAST(strftime('%s', 'now') AS INTEGER) * 1000);
END;
`;
