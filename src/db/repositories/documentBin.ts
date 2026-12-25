import type { SQLiteDatabase } from 'expo-sqlite';

import type { BinnedDocument } from '@/types/asset';

import { documentVisible } from '../accountScope';
import { rowToBinnedDocument } from '../mappers';
import { dbAll, dbFirst, dbRun, dbTransaction } from '../query';
import type { DocumentRow } from '../rows';
import { refreshAssetStatus } from './proof';
import { assertVaultEditable, assertVaultOpen } from './vaultAccess';

// Kept free of file-storage imports so this SQL can be tested against a real database.
const DOCUMENT_SELECT = `
  SELECT d.*, a.name AS asset_name, a.category AS asset_category, a.filed_as AS asset_filed_as
  FROM documents d
  LEFT JOIN assets a ON a.id = d.asset_id`;

/**
 * Moves a document to the bin. The row and its file stay put, so restoring brings it back exactly as it was.
 * While it is binned it no longer counts as proof: an item whose primary receipt goes loses that proof, and
 * gets it back on restore.
 */
export async function deleteDocument(db: SQLiteDatabase, id: string, now: number = Date.now()): Promise<void> {
  await assertVaultEditable(db, 'document', id);
  const document = await dbFirst<DocumentRow>(db, `${DOCUMENT_SELECT} WHERE d.id = ? AND d.deleted_at IS NULL`, [id]);
  if (!document) return;

  await dbTransaction(db, async () => {
    const owner = await dbFirst<{ id: string }>(db, 'SELECT id FROM assets WHERE receipt_uri = ?', [
      document.file_uri,
    ]);
    await dbRun(db, 'UPDATE documents SET deleted_at = ? WHERE id = ?', [now, id]);
    if (owner) await dbRun(db, 'UPDATE assets SET receipt_uri = NULL WHERE id = ?', [owner.id]);
    const affectedAssetId = owner?.id ?? document.asset_id;
    if (affectedAssetId) await refreshAssetStatus(db, affectedAssetId);
  });
}

/** Brings a document back from the bin. A receipt becomes its item's primary receipt again if it has none. */
export async function restoreDocument(db: SQLiteDatabase, id: string): Promise<void> {
  await assertVaultOpen(db, 'document', id);
  const document = await dbFirst<DocumentRow>(db, `${DOCUMENT_SELECT} WHERE d.id = ? AND d.deleted_at IS NOT NULL`, [
    id,
  ]);
  if (!document) return;

  await dbTransaction(db, async () => {
    await dbRun(db, 'UPDATE documents SET deleted_at = NULL WHERE id = ?', [id]);
    if (document.asset_id) {
      if (document.kind === 'receipt') {
        await dbRun(db, 'UPDATE assets SET receipt_uri = ? WHERE id = ? AND receipt_uri IS NULL', [
          document.file_uri,
          document.asset_id,
        ]);
      }
      await refreshAssetStatus(db, document.asset_id);
    }
  });
}

/** Documents in the bin, most recently deleted first. */
export async function listBinnedDocuments(db: SQLiteDatabase): Promise<BinnedDocument[]> {
  const rows = await dbAll<DocumentRow>(
    db,
    `${DOCUMENT_SELECT} WHERE d.deleted_at IS NOT NULL AND ${documentVisible()} ORDER BY d.deleted_at DESC`
  );
  return rows.map(rowToBinnedDocument);
}

/** Ids of documents in the bin, optionally only those deleted before `deletedBefore` (epoch milliseconds). */
export async function listBinnedDocumentIds(db: SQLiteDatabase, deletedBefore?: number): Promise<string[]> {
  const rows =
    deletedBefore === undefined
      ? await dbAll<{ id: string }>(
          db,
          `SELECT d.id FROM documents d LEFT JOIN assets a ON a.id = d.asset_id
           WHERE d.deleted_at IS NOT NULL AND ${documentVisible()}`
        )
      : await dbAll<{ id: string }>(
          db,
          `SELECT d.id FROM documents d LEFT JOIN assets a ON a.id = d.asset_id
           WHERE d.deleted_at IS NOT NULL AND d.deleted_at < ? AND ${documentVisible()}`,
          [deletedBefore]
        );
  return rows.map((row) => row.id);
}

