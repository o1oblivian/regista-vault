/**
 * v16: more than one photo per item.
 *
 * The cover stays in `assets.photo_uri`, so every list and card keeps working untouched. Extra photos (the
 * stock image next to your own, the serial plate, a scratch to show a buyer) live here. The files stay on this
 * phone like every other photo, so this table is not part of cloud sync.
 */
export const MIGRATION_V16 = `
CREATE TABLE IF NOT EXISTS asset_photos (
  id          TEXT PRIMARY KEY NOT NULL,
  asset_id    TEXT NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
  uri         TEXT NOT NULL,
  position    INTEGER NOT NULL DEFAULT 0,
  created_at  INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_asset_photos_asset ON asset_photos (asset_id, position);
`;
