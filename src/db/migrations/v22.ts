/**
 * v22: one profile row per signed-in account, holding whether it finished setup (account type, trade and crew, plan).
 *
 * A new account has no row until the app creates one with onboarding_completed = 0. An account that already owns
 * records on this phone was in use before this flow existed, so it is marked complete here and its access is not
 * interrupted: its workspace (the `sync.workspace.<user id>` entry in app_meta) holds assets or documents.
 */
export const MIGRATION_V22 = `
CREATE TABLE profiles (
  user_id               TEXT    PRIMARY KEY,
  onboarding_completed  INTEGER NOT NULL DEFAULT 0 CHECK (onboarding_completed IN (0, 1)),
  updated_at            INTEGER NOT NULL DEFAULT 0
);

INSERT OR IGNORE INTO profiles (user_id, onboarding_completed, updated_at)
SELECT substr(m.key, 16), 1, 0
FROM app_meta m
WHERE m.key LIKE 'sync.workspace.%'
  AND substr(m.key, 16) <> ''
  AND (
    EXISTS (SELECT 1 FROM assets a WHERE a.workspace_id = m.value)
    OR EXISTS (SELECT 1 FROM documents d WHERE d.workspace_id = m.value)
  );
`;
