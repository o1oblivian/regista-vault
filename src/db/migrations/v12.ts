/**
 * v12: sixteen categories that name what people actually own.
 *
 * - `category` moves from the nine of v11 to: footwear, bags, watches, jewellery, tech, cameras, audio,
 *   machinery, appliances, mobility, fitness, gaming, outdoor, instruments, eyewear and furniture. SQLite cannot
 *   alter a CHECK, so `assets` is rebuilt with the same copy-and-rename sequence as v7 and v11. `runMigrations`
 *   turns foreign keys off around a migration, so the children keep pointing at `assets` untouched.
 * - Items are re-filed. tech, machinery, appliances, furniture and watches keep their place. audiovisual splits by
 *   registered type (TVs, monitors and projectors are tech, consoles are gaming, cameras are cameras, the rest
 *   audio); luxury splits into bags or jewellery; office becomes tech; fleet becomes machinery, except bikes,
 *   which are mobility. An item with no registered type takes the default for its old category.
 * - Every column is carried across, including `gst_cents`.
 */
export const MIGRATION_V12 = `
CREATE TABLE assets_v12 (
  id                        TEXT PRIMARY KEY,
  name                      TEXT    NOT NULL,
  brand                     TEXT    NOT NULL,
  model_number              TEXT    NOT NULL,
  category                  TEXT    NOT NULL
                            CHECK (category IN ('footwear', 'bags', 'watches', 'jewellery', 'tech', 'cameras', 'audio', 'machinery',
                                                'appliances', 'mobility', 'fitness', 'gaming', 'outdoor', 'instruments',
                                                'eyewear', 'furniture')),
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

INSERT INTO assets_v12 (
  id, name, brand, model_number, category, serial_number, purchase_price_cents, currency, purchase_date,
  warranty_end_date, warranty_provider, photo_uri, receipt_uri, location, status, specs_json,
  maintenance_interval_days, next_service_date, service_notes, created_at, updated_at, store, deleted_at,
  item_type, tax_class, work_use_pct, gst_cents
)
SELECT
  id, name, brand, model_number,
  CASE
    WHEN category = 'audiovisual' THEN
      CASE
        WHEN item_type IN ('tv', 'monitor', 'projector', 'biz-monitor') THEN 'tech'
        WHEN item_type = 'console' THEN 'gaming'
        WHEN item_type = 'camera' THEN 'cameras'
        ELSE 'audio'
      END
    WHEN category = 'luxury' THEN
      CASE WHEN item_type IN ('jewellery', 'art') THEN 'jewellery' ELSE 'bags' END
    WHEN category = 'office' THEN 'tech'
    WHEN category = 'fleet' THEN
      CASE WHEN item_type = 'bike' THEN 'mobility' ELSE 'machinery' END
    ELSE category
  END,
  serial_number, purchase_price_cents, currency, purchase_date,
  warranty_end_date, warranty_provider, photo_uri, receipt_uri, location, status, specs_json,
  maintenance_interval_days, next_service_date, service_notes, created_at, updated_at, store, deleted_at,
  item_type, tax_class, work_use_pct, gst_cents
FROM assets;

DROP TABLE assets;
ALTER TABLE assets_v12 RENAME TO assets;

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
