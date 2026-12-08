/**
 * v25: each account sees only its own items.
 *
 * `owner_id` is the signed-in account (the auth user id). The triggers copy `account.active_user` onto a new row
 * when the insert left it empty, the same way v15 copies the active workspace. With nobody signed in the key is
 * absent and the triggers do nothing, so a row added while signed out stays unowned until that account returns.
 * Lists filter on this column (and on the active workspace, so a household still shares one ledger).
 * Sample rows are never stamped.
 */
export const MIGRATION_V25 = `
ALTER TABLE assets ADD COLUMN owner_id TEXT;
ALTER TABLE documents ADD COLUMN owner_id TEXT;
ALTER TABLE maintenance_records ADD COLUMN owner_id TEXT;

CREATE TRIGGER trg_assets_owner AFTER INSERT ON assets
WHEN NEW.owner_id IS NULL
  AND NEW.id NOT LIKE 'demo-%' AND NEW.id NOT LIKE 'seed-%'
  AND EXISTS (SELECT 1 FROM app_meta WHERE key = 'account.active_user')
BEGIN
  UPDATE assets SET owner_id = (SELECT value FROM app_meta WHERE key = 'account.active_user')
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
