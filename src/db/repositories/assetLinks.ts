import type { SQLiteDatabase } from 'expo-sqlite';

import { CHILD_LINK_ERROR, MISSING_PARENT_ERROR, SELF_LINK_ERROR } from '@/domain/assets/linking';
import type { Asset } from '@/types/asset';

import { assetVisible } from '../accountScope';
import { rowToAsset } from '../mappers';
import { dbAll, dbFirst, dbRun } from '../query';
import type { AssetRow } from '../rows';
import { assertVaultEditable } from './vaultAccess';

// Kept apart from `assets.ts`, which also stores photos and files, so linking can be used (and tested)
// without the file system, the same way `assetRow.ts` is kept.

/**
 * Throws when `parentId` cannot be the main item of `assetId`: itself, one of its own accessories at any depth, an
 * item that is not live, or an item in a different workspace.
 */
export async function assertValidParent(db: SQLiteDatabase, assetId: string, parentId: string | null): Promise<void> {
  if (!parentId) return;
  if (parentId === assetId) throw new Error(SELF_LINK_ERROR);
  const child = await dbFirst<{ workspace_id: string | null }>(db, 'SELECT workspace_id FROM assets WHERE id = ?', [assetId]);
  const parent = await dbFirst<{ parent_asset_id: string | null; workspace_id: string | null }>(
    db,
    'SELECT parent_asset_id, workspace_id FROM assets WHERE id = ? AND deleted_at IS NULL',
    [parentId]
  );
  if (!parent) throw new Error(MISSING_PARENT_ERROR);
  if (child?.workspace_id && parent.workspace_id && child.workspace_id !== parent.workspace_id) {
    throw new Error(MISSING_PARENT_ERROR);
  }
  const seen = new Set<string>([parentId]);
  let cursor = parent.parent_asset_id;
  while (cursor) {
    if (cursor === assetId) throw new Error(CHILD_LINK_ERROR);
    if (seen.has(cursor)) break;
    seen.add(cursor);
    const next = await dbFirst<{ parent_asset_id: string | null }>(
      db,
      'SELECT parent_asset_id FROM assets WHERE id = ? AND deleted_at IS NULL',
      [cursor]
    );
    cursor = next?.parent_asset_id ?? null;
  }
}

/** Live accessories linked to a main item, oldest filed first. */
export async function listLinkedAccessories(db: SQLiteDatabase, parentId: string): Promise<Asset[]> {
  const rows = await dbAll<AssetRow>(
    db,
    `SELECT * FROM assets WHERE parent_asset_id = ? AND deleted_at IS NULL AND ${assetVisible()} ORDER BY created_at ASC`,
    [parentId]
  );
  return rows.map(rowToAsset);
}

/** Links an accessory to a main item, or clears the link with null. Does not touch the main item or the accessory's files. */
export async function setAssetParent(db: SQLiteDatabase, assetId: string, parentId: string | null): Promise<void> {
  await assertVaultEditable(db, 'asset', assetId);
  const child = await dbFirst<{ id: string }>(db, 'SELECT id FROM assets WHERE id = ? AND deleted_at IS NULL', [assetId]);
  if (!child) throw new Error('Asset not found.');
  const next = parentId?.trim() || null;
  await assertValidParent(db, assetId, next);
  await dbRun(db, 'UPDATE assets SET parent_asset_id = ?, updated_at = ? WHERE id = ?', [next, Date.now(), assetId]);
}

/** Clears the link on every accessory of an item that is leaving the library, so none keeps a dangling id. */
export async function clearAccessoryLinks(db: SQLiteDatabase, parentId: string, now: number = Date.now()): Promise<void> {
  await dbRun(db, 'UPDATE assets SET parent_asset_id = NULL, updated_at = ? WHERE parent_asset_id = ?', [now, parentId]);
}
