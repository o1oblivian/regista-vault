/**
 * v1: initial schema. Shipped; never edit. It is superseded by v2, which drops
 * and rebuilds these tables (v1 was never written to by the app).
 */
export const MIGRATION_V1 = `
CREATE TABLE assets (
  id                   INTEGER PRIMARY KEY AUTOINCREMENT,
  name                 TEXT    NOT NULL,
  category             TEXT    NOT NULL DEFAULT 'equipment'
                       CHECK (category IN ('machinery', 'appliance', 'vehicle', 'equipment')),
  make                 TEXT,
  model                TEXT,
  serial_number        TEXT,
  barcode              TEXT,
  photo_uri            TEXT,
  location             TEXT,
  purchase_date        TEXT,
  purchase_price_cents INTEGER CHECK (purchase_price_cents IS NULL OR purchase_price_cents >= 0),
  warranty_expires_on  TEXT,
  usage_unit           TEXT    NOT NULL DEFAULT 'hours'
                       CHECK (usage_unit IN ('hours', 'km', 'miles', 'cycles')),
  usage_value          REAL    NOT NULL DEFAULT 0 CHECK (usage_value >= 0),
  status               TEXT    NOT NULL DEFAULT 'active'
                       CHECK (status IN ('active', 'retired', 'sold')),
  notes                TEXT,
  created_at           INTEGER NOT NULL,
  updated_at           INTEGER NOT NULL
);
CREATE INDEX idx_assets_category ON assets (category);
CREATE INDEX idx_assets_status   ON assets (status);
CREATE INDEX idx_assets_barcode  ON assets (barcode);

CREATE TABLE consumables (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  asset_id      INTEGER REFERENCES assets (id) ON DELETE SET NULL,
  name          TEXT    NOT NULL,
  kind          TEXT    NOT NULL DEFAULT 'other'
                CHECK (kind IN ('oil', 'lubricant', 'fluid', 'filter', 'belt', 'part', 'other')),
  spec          TEXT,
  part_number   TEXT,
  barcode       TEXT,
  quantity      REAL    NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  unit          TEXT    NOT NULL DEFAULT 'pcs',
  min_quantity  REAL    NOT NULL DEFAULT 0 CHECK (min_quantity >= 0),
  notes         TEXT,
  created_at    INTEGER NOT NULL,
  updated_at    INTEGER NOT NULL
);
CREATE INDEX idx_consumables_asset   ON consumables (asset_id);
CREATE INDEX idx_consumables_barcode ON consumables (barcode);

CREATE TABLE maintenance_tasks (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  asset_id          INTEGER NOT NULL REFERENCES assets (id) ON DELETE CASCADE,
  consumable_id     INTEGER REFERENCES consumables (id) ON DELETE SET NULL,
  title             TEXT    NOT NULL,
  description       TEXT,
  interval_days     INTEGER CHECK (interval_days IS NULL OR interval_days > 0),
  interval_usage    REAL    CHECK (interval_usage IS NULL OR interval_usage > 0),
  last_done_at      INTEGER,
  last_done_usage   REAL,
  next_due_at       INTEGER,
  next_due_usage    REAL,
  is_active         INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at        INTEGER NOT NULL,
  updated_at        INTEGER NOT NULL
);
CREATE INDEX idx_tasks_asset    ON maintenance_tasks (asset_id);
CREATE INDEX idx_tasks_due_date ON maintenance_tasks (next_due_at) WHERE is_active = 1;

CREATE TABLE maintenance_logs (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  asset_id          INTEGER NOT NULL REFERENCES assets (id) ON DELETE CASCADE,
  task_id           INTEGER REFERENCES maintenance_tasks (id) ON DELETE SET NULL,
  consumable_id     INTEGER REFERENCES consumables (id) ON DELETE SET NULL,
  quantity_used     REAL    CHECK (quantity_used IS NULL OR quantity_used >= 0),
  performed_at      INTEGER NOT NULL,
  usage_at_service  REAL,
  cost_cents        INTEGER CHECK (cost_cents IS NULL OR cost_cents >= 0),
  performed_by      TEXT,
  notes             TEXT,
  created_at        INTEGER NOT NULL
);
CREATE INDEX idx_logs_asset_date ON maintenance_logs (asset_id, performed_at DESC);
CREATE INDEX idx_logs_task       ON maintenance_logs (task_id);

CREATE TABLE documents (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  asset_id     INTEGER REFERENCES assets (id) ON DELETE CASCADE,
  log_id       INTEGER REFERENCES maintenance_logs (id) ON DELETE SET NULL,
  title        TEXT    NOT NULL,
  doc_type     TEXT    NOT NULL DEFAULT 'other'
               CHECK (doc_type IN ('manual', 'warranty', 'receipt', 'invoice', 'photo', 'other')),
  file_uri     TEXT    NOT NULL,
  mime_type    TEXT,
  size_bytes   INTEGER CHECK (size_bytes IS NULL OR size_bytes >= 0),
  expires_on   TEXT,
  notes        TEXT,
  created_at   INTEGER NOT NULL
);
CREATE INDEX idx_documents_asset ON documents (asset_id);
CREATE INDEX idx_documents_log   ON documents (log_id);
`;
