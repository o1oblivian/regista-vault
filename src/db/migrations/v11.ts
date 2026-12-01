/**
 * v11: nine real-world categories, and the GST the owner reads off a receipt.
 *
 * - `category` is widened from six values to nine: tech, audiovisual, machinery, appliances, furniture,
 *   watches, luxury, office and fleet. SQLite cannot alter a CHECK, so `assets` is rebuilt with the same
 *   copy-and-rename sequence as v7. `runMigrations` turns foreign keys off around a migration, so the
 *   children (`maintenance_records`, `documents`) keep pointing at `assets` and none of their rows are touched.
 * - Existing items are re-filed: electronics become tech, tools become machinery, bags become luxury. Where an
 *   item was registered by type, the type decides instead (a TV is audiovisual, a router is office, a van is
 *   fleet), because the type says more than the old broad bucket did.
 * - `gst_cents` is the GST amount printed on the receipt, exactly as the owner typed it. It is a record of what
 *   a document says. Regista never calculates or checks it. NULL means the owner did not enter one.
 */
export const MIGRATION_V11 = `
CREATE TABLE assets_v11 (
  id                        TEXT PRIMARY KEY,
  name                      TEXT    NOT NULL,
  brand                     TEXT    NOT NULL,
  model_number              TEXT    NOT NULL,
  category                  TEXT    NOT NULL
                            CHECK (category IN ('tech', 'audiovisual', 'machinery', 'appliances', 'furniture',
                                                'watches', 'luxury', 'office', 'fleet')),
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
  deleted_at                INTEGER,
  item_type                 TEXT,
  tax_class                 TEXT CHECK (tax_class IN ('work', 'personal', 'collectible')),
  work_use_pct              INTEGER NOT NULL DEFAULT 100 CHECK (work_use_pct BETWEEN 1 AND 100),
  gst_cents                 INTEGER CHECK (gst_cents IS NULL OR gst_cents >= 0)
);

INSERT INTO assets_v11 (
  id, name, brand, model_number, category, serial_number, purchase_price_cents, currency, purchase_date,
  warranty_end_date, warranty_provider, photo_uri, receipt_uri, location, status, specs_json,
  maintenance_interval_days, next_service_date, service_notes, created_at, updated_at, store, deleted_at,
  item_type, tax_class, work_use_pct
)
SELECT
  id, name, brand, model_number,
  CASE
    WHEN item_type IN ('monitor', 'tv', 'audio', 'console', 'camera', 'headphones', 'projector', 'biz-monitor', 'biz-av')
      THEN 'audiovisual'
    WHEN item_type IN ('printer', 'router', 'biz-server', 'biz-network', 'biz-printer', 'biz-ups') THEN 'office'
    WHEN item_type IN ('biz-clinical', 'biz-dental', 'biz-lab') THEN 'machinery'
    WHEN item_type IN ('bike', 'biz-van', 'biz-trailer', 'biz-forklift', 'biz-ev-charger', 'biz-pallet-jack') THEN 'fleet'
    WHEN item_type = 'bbq' THEN 'appliances'
    WHEN item_type IN ('jewellery', 'art') THEN 'luxury'
    WHEN category = 'electronics' THEN 'tech'
    WHEN category = 'tools' THEN 'machinery'
    WHEN category = 'bags' THEN 'luxury'
    ELSE category
  END,
  serial_number, purchase_price_cents, currency, purchase_date,
  warranty_end_date, warranty_provider, photo_uri, receipt_uri, location, status, specs_json,
  maintenance_interval_days, next_service_date, service_notes, created_at, updated_at, store, deleted_at,
  item_type, tax_class, work_use_pct
FROM assets;

DROP TABLE assets;
ALTER TABLE assets_v11 RENAME TO assets;

CREATE INDEX idx_assets_category     ON assets (category);
CREATE INDEX idx_assets_next_service ON assets (next_service_date);
CREATE INDEX idx_assets_deleted      ON assets (deleted_at);
CREATE INDEX idx_assets_item_type    ON assets (item_type);
CREATE INDEX idx_assets_tax_class    ON assets (tax_class);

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
