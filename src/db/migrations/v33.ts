/**
 * v33: Garden, Lawn & Property and Safety & Compliance.
 *
 * SQLite cannot change the category CHECK, so `assets` is rebuilt and every column is copied across, as v32 did.
 * Existing rows keep their category. Every trigger that names `assets` is dropped first and created again, and so
 * are its indexes. `garden` and `safety` are the household ids. `grounds` is the commercial garden id. Commercial
 * safety stays `security`.
 */
export const MIGRATION_V33 = `
DROP TRIGGER IF EXISTS trg_documents_workspace;
DROP TRIGGER IF EXISTS trg_documents_owner;
DROP TRIGGER IF EXISTS trg_maintenance_workspace;
DROP TRIGGER IF EXISTS trg_maintenance_owner;
DROP TRIGGER IF EXISTS trg_assets_workspace;
DROP TRIGGER IF EXISTS trg_assets_owner;
DROP TRIGGER IF EXISTS trg_assets_touch;
DROP TRIGGER IF EXISTS trg_assets_tombstone;

CREATE TABLE assets_v33 (
  id                        TEXT PRIMARY KEY,
  name                      TEXT    NOT NULL,
  brand                     TEXT    NOT NULL,
  model_number              TEXT    NOT NULL,
  category                  TEXT    NOT NULL
                            CHECK (category IN ('footwear', 'bags', 'accessories', 'watches', 'jewellery', 'tech', 'electronics',
                                                'cameras', 'audio', 'machinery', 'cars', 'garden', 'safety', 'appliances', 'mobility', 'fitness', 'gaming',
                                                'outdoor', 'instruments', 'eyewear', 'furniture', 'fragrance', 'apparel',
                                                'collectibles', 'wine',
                                                'vehicles', 'plant', 'trades', 'it', 'fitout', 'security', 'grounds', 'studio', 'warehouse',
                                                'hospitality', 'retail', 'facility', 'clinical', 'telecom', 'testing')),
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
  next_service_time         TEXT,
  service_notes             TEXT,
  created_at                INTEGER NOT NULL,
  updated_at                INTEGER NOT NULL,
  store                     TEXT,
  deleted_at                INTEGER,
  item_type                 TEXT,
  tax_class                 TEXT CHECK (tax_class IN ('work', 'personal', 'collectible')),
  work_use_pct              INTEGER NOT NULL DEFAULT 100 CHECK (work_use_pct BETWEEN 1 AND 100),
  gst_cents                 INTEGER CHECK (gst_cents IS NULL OR gst_cents >= 0),
  workspace_id              TEXT,
  filed_as                  TEXT CHECK (filed_as IN ('work', 'personal', 'collectible', 'school')),
  extended_warranty         INTEGER NOT NULL DEFAULT 0,
  extended_warranty_note    TEXT,
  price_tax                 TEXT,
  replacement_value_cents   INTEGER CHECK (replacement_value_cents IS NULL OR replacement_value_cents >= 0),
  acv_cents                 INTEGER CHECK (acv_cents IS NULL OR acv_cents >= 0),
  owner_id                  TEXT,
  second_name               TEXT NOT NULL DEFAULT '',
  listed_at                 INTEGER,
  listed_platform           TEXT NOT NULL DEFAULT '',
  listed_price_cents        INTEGER,
  listing_status            TEXT NOT NULL DEFAULT '',
  listing_check_at          INTEGER,
  sold_at                   INTEGER,
  sold_price_cents          INTEGER,
  sold_platform             TEXT NOT NULL DEFAULT '',
  tax_claimable             INTEGER NOT NULL DEFAULT 0 CHECK (tax_claimable IN (0, 1)),
  tax_region                TEXT
);

INSERT INTO assets_v33 (
  id, name, brand, model_number, category, serial_number, purchase_price_cents, currency, purchase_date,
  warranty_end_date, warranty_provider, photo_uri, receipt_uri, location, status, specs_json,
  maintenance_interval_days, next_service_date, next_service_time, service_notes, created_at, updated_at, store, deleted_at,
  item_type, tax_class, work_use_pct, gst_cents, workspace_id, filed_as, extended_warranty,
  extended_warranty_note, price_tax, replacement_value_cents, acv_cents, owner_id, second_name,
  listed_at, listed_platform, listed_price_cents, listing_status, listing_check_at,
  sold_at, sold_price_cents, sold_platform, tax_claimable, tax_region
)
SELECT
  id, name, brand, model_number, category, serial_number, purchase_price_cents, currency, purchase_date,
  warranty_end_date, warranty_provider, photo_uri, receipt_uri, location, status, specs_json,
  maintenance_interval_days, next_service_date, next_service_time, service_notes, created_at, updated_at, store, deleted_at,
  item_type, tax_class, work_use_pct, gst_cents, workspace_id, filed_as, extended_warranty,
  extended_warranty_note, price_tax, replacement_value_cents, acv_cents, owner_id, second_name,
  listed_at, listed_platform, listed_price_cents, listing_status, listing_check_at,
  sold_at, sold_price_cents, sold_platform, tax_claimable, tax_region
FROM assets;

DROP TABLE assets;
ALTER TABLE assets_v33 RENAME TO assets;

CREATE INDEX idx_assets_category     ON assets (category);
CREATE INDEX idx_assets_next_service ON assets (next_service_date);
CREATE INDEX idx_assets_deleted      ON assets (deleted_at);
CREATE INDEX idx_assets_item_type    ON assets (item_type);
CREATE INDEX idx_assets_tax_class    ON assets (tax_class);
CREATE INDEX idx_assets_workspace    ON assets (workspace_id);
CREATE INDEX idx_assets_filed_as     ON assets (filed_as);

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

CREATE TRIGGER trg_assets_workspace AFTER INSERT ON assets
WHEN NEW.workspace_id IS NULL
  AND NEW.id NOT LIKE 'demo-%' AND NEW.id NOT LIKE 'seed-%'
  AND EXISTS (SELECT 1 FROM app_meta WHERE key = 'sync.active_workspace')
BEGIN
  UPDATE assets SET workspace_id = (SELECT value FROM app_meta WHERE key = 'sync.active_workspace')
  WHERE id = NEW.id;
END;

CREATE TRIGGER trg_assets_owner AFTER INSERT ON assets
WHEN NEW.owner_id IS NULL
  AND NEW.id NOT LIKE 'demo-%' AND NEW.id NOT LIKE 'seed-%'
  AND EXISTS (SELECT 1 FROM app_meta WHERE key = 'account.active_user')
BEGIN
  UPDATE assets SET owner_id = (SELECT value FROM app_meta WHERE key = 'account.active_user')
  WHERE id = NEW.id;
END;

CREATE TRIGGER trg_documents_workspace AFTER INSERT ON documents
WHEN NEW.workspace_id IS NULL
  AND EXISTS (SELECT 1 FROM app_meta WHERE key = 'sync.active_workspace')
BEGIN
  UPDATE documents SET workspace_id = CASE
    WHEN NEW.asset_id IS NULL THEN (SELECT value FROM app_meta WHERE key = 'sync.active_workspace')
    ELSE (SELECT workspace_id FROM assets WHERE id = NEW.asset_id)
  END
  WHERE id = NEW.id;
END;

CREATE TRIGGER trg_documents_owner AFTER INSERT ON documents
WHEN NEW.owner_id IS NULL
  AND EXISTS (SELECT 1 FROM app_meta WHERE key = 'account.active_user')
BEGIN
  UPDATE documents SET owner_id = COALESCE(
    (SELECT owner_id FROM assets WHERE id = NEW.asset_id),
    (SELECT value FROM app_meta WHERE key = 'account.active_user')
  )
  WHERE id = NEW.id;
END;

CREATE TRIGGER trg_maintenance_workspace AFTER INSERT ON maintenance_records
WHEN NEW.workspace_id IS NULL
  AND EXISTS (SELECT 1 FROM app_meta WHERE key = 'sync.active_workspace')
BEGIN
  UPDATE maintenance_records SET workspace_id = (SELECT workspace_id FROM assets WHERE id = NEW.asset_id)
  WHERE id = NEW.id;
END;

CREATE TRIGGER trg_maintenance_owner AFTER INSERT ON maintenance_records
WHEN NEW.owner_id IS NULL
  AND EXISTS (SELECT 1 FROM app_meta WHERE key = 'account.active_user')
BEGIN
  UPDATE maintenance_records SET owner_id = COALESCE(
    (SELECT owner_id FROM assets WHERE id = NEW.asset_id),
    (SELECT value FROM app_meta WHERE key = 'account.active_user')
  )
  WHERE id = NEW.id;
END;
`;
