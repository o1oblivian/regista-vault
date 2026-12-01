/**
 * v13: a second, business deck of fourteen categories beside the sixteen personal ones.
 *
 * - `category` may now also be: it, plant, trades, vehicles, fitout, hospitality, retail, studio, warehouse,
 *   security, facility, clinical, telecom or testing. SQLite cannot alter a CHECK, so `assets` is rebuilt with the
 *   same copy-and-rename sequence as v7, v11 and v12. `runMigrations` turns foreign keys off around a migration,
 *   so the children keep pointing at `assets` untouched.
 * - Items registered as a business type (`biz-*`) move into the business deck, whatever category they had. Every
 *   other item keeps its category. Mirrors the `category` of each business entry in the registry; a test keeps the
 *   two in step.
 * - Every column is carried across, including `gst_cents`.
 */
export const MIGRATION_V13 = `
CREATE TABLE assets_v13 (
  id                        TEXT PRIMARY KEY,
  name                      TEXT    NOT NULL,
  brand                     TEXT    NOT NULL,
  model_number              TEXT    NOT NULL,
  category                  TEXT    NOT NULL
                            CHECK (category IN ('footwear', 'bags', 'watches', 'jewellery', 'tech', 'cameras', 'audio', 'machinery',
                                                'appliances', 'mobility', 'fitness', 'gaming', 'outdoor', 'instruments',
                                                'eyewear', 'furniture',
                                                'it', 'plant', 'trades', 'vehicles', 'fitout', 'hospitality', 'retail', 'studio',
                                                'warehouse', 'security', 'facility', 'clinical', 'telecom', 'testing')),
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

INSERT INTO assets_v13 (
  id, name, brand, model_number, category, serial_number, purchase_price_cents, currency, purchase_date,
  warranty_end_date, warranty_provider, photo_uri, receipt_uri, location, status, specs_json,
  maintenance_interval_days, next_service_date, service_notes, created_at, updated_at, store, deleted_at,
  item_type, tax_class, work_use_pct, gst_cents
)
SELECT
  id, name, brand, model_number,
  CASE
    WHEN item_type IN ('biz-laptop', 'biz-workstation', 'biz-server', 'biz-network', 'biz-phone', 'biz-monitor', 'biz-ups') THEN 'it'
    WHEN item_type IN ('biz-pos', 'biz-scanner', 'biz-cash-drawer', 'biz-label-printer') THEN 'retail'
    WHEN item_type IN ('biz-printer', 'biz-desk', 'biz-chair', 'biz-av') THEN 'fitout'
    WHEN item_type IN ('biz-safe', 'biz-extinguisher', 'biz-alarm', 'biz-fire-panel', 'biz-access') THEN 'security'
    WHEN item_type IN ('biz-coolroom', 'biz-freezer', 'biz-oven', 'biz-espresso', 'biz-dishwasher', 'biz-ice', 'biz-fryer') THEN 'hospitality'
    WHEN item_type IN ('biz-generator', 'biz-compressor', 'biz-cnc', 'biz-welder', 'biz-pump') THEN 'plant'
    WHEN item_type IN ('biz-power-tool', 'biz-ladder') THEN 'trades'
    WHEN item_type IN ('biz-test-gear', 'biz-lab') THEN 'testing'
    WHEN item_type IN ('biz-van', 'biz-trailer', 'biz-ev-charger') THEN 'vehicles'
    WHEN item_type IN ('biz-forklift', 'biz-pallet-jack', 'biz-racking') THEN 'warehouse'
    WHEN item_type IN ('biz-hvac', 'biz-hot-water', 'biz-solar', 'biz-lift', 'biz-scrubber') THEN 'facility'
    WHEN item_type IN ('biz-aed', 'biz-clinical', 'biz-dental', 'biz-autoclave') THEN 'clinical'
    WHEN item_type IN ('biz-camera', 'biz-audio-gear', 'biz-lighting') THEN 'studio'
    WHEN item_type IN ('biz-radio', 'biz-phone-system') THEN 'telecom'
    ELSE category
  END,
  serial_number, purchase_price_cents, currency, purchase_date,
  warranty_end_date, warranty_provider, photo_uri, receipt_uri, location, status, specs_json,
  maintenance_interval_days, next_service_date, service_notes, created_at, updated_at, store, deleted_at,
  item_type, tax_class, work_use_pct, gst_cents
FROM assets;

DROP TABLE assets;
ALTER TABLE assets_v13 RENAME TO assets;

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
