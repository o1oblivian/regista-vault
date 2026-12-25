import type { SQLiteDatabase } from 'expo-sqlite';

import { createId } from '@/lib/ids';
import { deleteMedia, persistMedia } from '@/lib/mediaStorage';
import type { NewDocumentInput, VaultDocument } from '@/types/asset';

import { documentVisible } from '../accountScope';
import { rowToDocument } from '../mappers';
import { dbAll, dbFirst, dbRun, dbTransaction } from '../query';
import type { DocumentRow } from '../rows';
import { refreshAssetStatus } from './proof';
import { assertVaultEditable } from './vaultAccess';

const DOCUMENT_SELECT = `
  SELECT d.*, a.name AS asset_name, a.category AS asset_category, a.filed_as AS asset_filed_as
  FROM documents d
  LEFT JOIN assets a ON a.id = d.asset_id`;

/**
 * What the Vault and item screens show: documents that are not themselves in the bin, and, because they go
 * with their item, not those of an item in the bin either. Unlinked documents always show.
 */
const DOCUMENT_VISIBLE = '(d.deleted_at IS NULL AND (d.asset_id IS NULL OR a.deleted_at IS NULL))';

export async function listDocuments(db: SQLiteDatabase): Promise<VaultDocument[]> {
  const rows = await dbAll<DocumentRow>(
    db,
    `${DOCUMENT_SELECT} WHERE ${DOCUMENT_VISIBLE} AND ${documentVisible()} ORDER BY d.created_at DESC`
  );
  return rows.map(rowToDocument);
}

export async function getDocument(db: SQLiteDatabase, id: string): Promise<VaultDocument | null> {
  const row = await dbFirst<DocumentRow>(
    db,
    `${DOCUMENT_SELECT} WHERE d.id = ? AND ${DOCUMENT_VISIBLE} AND ${documentVisible()}`,
    [id]
  );
  return row ? rowToDocument(row) : null;
}

export async function listAssetDocuments(db: SQLiteDatabase, assetId: string): Promise<VaultDocument[]> {
  const rows = await dbAll<DocumentRow>(
    db,
    `${DOCUMENT_SELECT} WHERE d.asset_id = ? AND d.deleted_at IS NULL ORDER BY d.created_at DESC`,
    [assetId]
  );
  return rows.map(rowToDocument);
}

/** Inserts a row for a file that is already in permanent storage. Call inside a transaction. */
export async function insertDocumentRow(
  db: SQLiteDatabase,
  input: Omit<VaultDocument, 'id' | 'assetName' | 'createdAt'>
): Promise<string> {
  const id = createId('doc');
  await dbRun(
    db,
    `INSERT INTO documents (id, asset_id, kind, title, file_uri, mime_type, size_bytes, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      input.assetId ?? null,
      input.kind,
      input.title.trim(),
      input.fileUri,
      input.mimeType ?? null,
      input.sizeBytes ?? null,
      Date.now(),
    ]
  );
  return id;
}

/**
 * Stores a captured or picked file in the vault. `input.fileUri` is the temporary
 * source; the copy in permanent storage is what gets recorded. A receipt linked to an
 * asset that has no receipt yet also becomes that asset's primary receipt.
 */
export async function createDocument(db: SQLiteDatabase, input: NewDocumentInput): Promise<void> {
  if (input.assetId) await assertVaultEditable(db, 'asset', input.assetId);
  const storedUri = await persistMedia(
    input.fileUri,
    input.kind === 'receipt' ? 'receipts' : 'documents',
    input.mimeType
  );

  try {
    await dbTransaction(db, async () => {
      await insertDocumentRow(db, { ...input, fileUri: storedUri });
      if (input.assetId) {
        if (input.kind === 'receipt') {
          await dbRun(db, 'UPDATE assets SET receipt_uri = ? WHERE id = ? AND receipt_uri IS NULL', [
            storedUri,
            input.assetId,
          ]);
        }
        // Receipts and warranty cards both count as proof, so any linked document re-derives the status.
        await refreshAssetStatus(db, input.assetId);
      }
    });
  } catch (error) {
    deleteMedia(storedUri);
    throw error;
  }
}

/** Permanently removes a document that is in the bin, with its file. A live document is left alone. */
export async function deleteDocumentForever(db: SQLiteDatabase, id: string): Promise<void> {
  const document = await dbFirst<{ file_uri: string }>(
    db,
    'SELECT file_uri FROM documents WHERE id = ? AND deleted_at IS NOT NULL',
    [id]
  );
  if (!document) return;

  await dbRun(db, 'DELETE FROM documents WHERE id = ?', [id]);
  // The same file can back an item's primary receipt; only remove it when nothing else points at it.
  const stillUsed = await dbFirst(
    db,
    `SELECT 1 AS used FROM documents WHERE file_uri = ?
     UNION ALL SELECT 1 FROM assets WHERE receipt_uri = ? OR photo_uri = ? LIMIT 1`,
    [document.file_uri, document.file_uri, document.file_uri]
  );
  if (!stillUsed) deleteMedia(document.file_uri);
}
