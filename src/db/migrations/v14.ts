/**
 * v14: multi-tenant workspaces, groundwork for syncing a household or a crew through Supabase.
 *
 * - `workspaces`: one row per household or business. `type` is residential or industrial, `plan_tier` is solo,
 *   duo or fleet, and `max_seats` is the seat limit (1 solo, 2 duo, 999 fleet). `owner_user_id` is null until
 *   the owner signs in.
 * - `workspace_members`: who belongs to a workspace and on which device, as owner, partner or technician.
 * - `workspace_id` (nullable, indexed) on `assets`, `documents` and `maintenance_records`. Every existing row
 *   keeps a null workspace, so nothing is changed or lost; rows are assigned to a workspace when sync is on.
 *
 * Columns are added in place with ALTER TABLE, so no table is rebuilt and no data is copied. (The original
 * `maintenance_logs` table was dropped in v2; service history lives in `maintenance_records`.)
 */
export const MIGRATION_V14 = `
CREATE TABLE IF NOT EXISTS workspaces (
  id            TEXT PRIMARY KEY,
  name          TEXT    NOT NULL,
  type          TEXT    NOT NULL CHECK (type IN ('residential', 'industrial')),
  plan_tier     TEXT    NOT NULL CHECK (plan_tier IN ('solo', 'duo', 'fleet')),
  max_seats     INTEGER NOT NULL CHECK (max_seats >= 1),
  owner_user_id TEXT,
  created_at    INTEGER NOT NULL,
  updated_at    INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS workspace_members (
  id           TEXT PRIMARY KEY,
  workspace_id TEXT    NOT NULL REFERENCES workspaces (id) ON DELETE CASCADE,
  user_id      TEXT    NOT NULL,
  role         TEXT    NOT NULL CHECK (role IN ('owner', 'partner', 'technician')),
  device_name  TEXT    NOT NULL DEFAULT '',
  joined_at    INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_workspace_members_workspace ON workspace_members (workspace_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_workspace_members_user ON workspace_members (workspace_id, user_id);

ALTER TABLE assets              ADD COLUMN workspace_id TEXT;
ALTER TABLE documents           ADD COLUMN workspace_id TEXT;
ALTER TABLE maintenance_records ADD COLUMN workspace_id TEXT;
CREATE INDEX IF NOT EXISTS idx_assets_workspace      ON assets (workspace_id);
CREATE INDEX IF NOT EXISTS idx_documents_workspace   ON documents (workspace_id);
CREATE INDEX IF NOT EXISTS idx_maintenance_workspace ON maintenance_records (workspace_id);
`;