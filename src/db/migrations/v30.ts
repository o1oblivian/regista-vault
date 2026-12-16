/**
 * v30: extra photos can be backed up and restored with the item.
 *
 * `asset_photos` gains `updated_at`, kept current by a trigger, so a restored gallery replaces an older copy
 * and leaves a newer one alone. Deleting an extra photo, including when its item is deleted, writes a
 * tombstone, so a later restore does not bring that photo back.
 */
export const MIGRATION_V30 = `
ALTER TABLE asset_photos ADD COLUMN updated_at INTEGER NOT NULL DEFAULT 0;
UPDATE asset_photos SET updated_at = created_at;

CREATE TRIGGER trg_asset_photos_touch AFTER UPDATE ON asset_photos
WHEN NEW.updated_at = OLD.updated_at
BEGIN
  UPDATE asset_photos SET updated_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000 WHERE id = NEW.id;
END;

CREATE TRIGGER trg_asset_photos_stamp AFTER INSERT ON asset_photos
WHEN NEW.updated_at = 0
BEGIN
  UPDATE asset_photos SET updated_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000 WHERE id = NEW.id;
END;

CREATE TRIGGER trg_asset_photos_tombstone AFTER DELETE ON asset_photos
BEGIN
  INSERT OR REPLACE INTO deleted_records (table_name, record_id, deleted_at)
  VALUES ('asset_photos', OLD.id, CAST(strftime('%s', 'now') AS INTEGER) * 1000);
END;
`;
