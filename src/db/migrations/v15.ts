/**
 * v15: new rows join the active workspace on their own.
 *
 * While someone is signed in with cloud sync on, `app_meta` holds the id of their workspace under
 * `sync.active_workspace`. These triggers stamp that id onto every asset, document and service record the moment
 * it is inserted, whichever code path inserts it (the add form, an import, a restore), so nothing has to remember
 * to set `workspace_id`. With nobody signed in the key is absent and the triggers do nothing, so rows stay on this
 * phone only.
 *
 * Two rules keep the server happy and the sample data private:
 *  - Sample and demo items (ids starting `seed-` or `demo-`) are never assigned, so they are never uploaded.
 *  - A document or service record is only assigned when the item it belongs to is, because the server refuses a
 *    child whose parent it has never seen. (A document with no item is assigned to the active workspace.)
 *
 * Existing rows are assigned by `assignWorkspace` when sync is first switched on.
 */
export const MIGRATION_V15 = `
CREATE TRIGGER trg_assets_workspace AFTER INSERT ON assets
WHEN NEW.workspace_id IS NULL
  AND NEW.id NOT LIKE 'demo-%' AND NEW.id NOT LIKE 'seed-%'
  AND EXISTS (SELECT 1 FROM app_meta WHERE key = 'sync.active_workspace')
BEGIN
  UPDATE assets SET workspace_id = (SELECT value FROM app_meta WHERE key = 'sync.active_workspace')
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

CREATE TRIGGER trg_maintenance_workspace AFTER INSERT ON maintenance_records
WHEN NEW.workspace_id IS NULL
  AND EXISTS (SELECT 1 FROM app_meta WHERE key = 'sync.active_workspace')
BEGIN
  UPDATE maintenance_records SET workspace_id = (SELECT workspace_id FROM assets WHERE id = NEW.asset_id)
  WHERE id = NEW.id;
END;
`;
