/**
 * v6: sync-ready bookkeeping, done entirely in SQL so no repository query changes.
 *
 * Syncing to a server later needs two facts about every row: when it last changed, and which rows were
 * deleted. This migration provides both without touching the app code that writes the data:
 * - `maintenance_records` and `documents` gain `updated_at` (backfilled from `created_at`). `assets` already has it.
 * - Triggers keep `updated_at` current on every update, even when the writing code forgets to.
 * - Deleting a row, including by an `ON DELETE CASCADE`, records a tombstone in `deleted_records`, so a future
 *   sync can tell "deleted here" from "never existed here".
 */
export const MIGRATION_V6 = `
ALTER TABLE maintenance_records ADD COLUMN updated_at INTEGER NOT NULL DEFAULT 0;
ALTER TABLE documents           ADD COLUMN updated_at INTEGER NOT NULL DEFAULT 0;
UPDATE maintenance_records SET updated_at = created_at;
UPDATE documents           SET updated_at = created_at;

CREATE TABLE deleted_records (
  table_name TEXT    NOT NULL,
  record_id  TEXT    NOT NULL,
  deleted_at INTEGER NOT NULL,
  PRIMARY KEY (table_name, record_id)
);
CREATE INDEX idx_deleted_records_at ON deleted_records (deleted_at);

CREATE TRIGGER trg_assets_touch AFTER UPDATE ON assets
WHEN NEW.updated_at = OLD.updated_at
BEGIN
  UPDATE assets SET updated_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000 WHERE id = NEW.id;
END;

CREATE TRIGGER trg_maintenance_touch AFTER UPDATE ON maintenance_records
WHEN NEW.updated_at = OLD.updated_at
BEGIN
  UPDATE maintenance_records SET updated_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000 WHERE id = NEW.id;
END;

CREATE TRIGGER trg_documents_touch AFTER UPDATE ON documents
WHEN NEW.updated_at = OLD.updated_at
BEGIN
  UPDATE documents SET updated_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000 WHERE id = NEW.id;
END;

-- Rows inserted by code that predates this column arrive with updated_at = 0; stamp them on the way in.
CREATE TRIGGER trg_maintenance_stamp AFTER INSERT ON maintenance_records
WHEN NEW.updated_at = 0
BEGIN
  UPDATE maintenance_records SET updated_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000 WHERE id = NEW.id;
END;

CREATE TRIGGER trg_documents_stamp AFTER INSERT ON documents
WHEN NEW.updated_at = 0
BEGIN
  UPDATE documents SET updated_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000 WHERE id = NEW.id;
END;

CREATE TRIGGER trg_assets_tombstone AFTER DELETE ON assets
BEGIN
  INSERT OR REPLACE INTO deleted_records (table_name, record_id, deleted_at)
  VALUES ('assets', OLD.id, CAST(strftime('%s', 'now') AS INTEGER) * 1000);
END;

CREATE TRIGGER trg_maintenance_tombstone AFTER DELETE ON maintenance_records
BEGIN
  INSERT OR REPLACE INTO deleted_records (table_name, record_id, deleted_at)
  VALUES ('maintenance_records', OLD.id, CAST(strftime('%s', 'now') AS INTEGER) * 1000);
END;

CREATE TRIGGER trg_documents_tombstone AFTER DELETE ON documents
BEGIN
  INSERT OR REPLACE INTO deleted_records (table_name, record_id, deleted_at)
  VALUES ('documents', OLD.id, CAST(strftime('%s', 'now') AS INTEGER) * 1000);
END;
`;
