import type { SQLiteDatabase } from 'expo-sqlite';

import { deriveAssetStatus } from '@/lib/asset-status';

import { dbFirst, dbRun } from '../query';

/**
 * Recomputes an asset's proof status from its serial number, its receipt (the primary receipt or
 * any receipt linked in the Vault) and its warranty card (a warranty document in the Vault).
 * Call inside the same transaction as the change that affects any of them.
 */
export async function refreshAssetStatus(db: SQLiteDatabase, assetId: string): Promise<void> {
  const row = await dbFirst<{
    serial_number: string | null;
    receipt_uri: string | null;
    receipt_doc_uri: string | null;
    warranty_doc_uri: string | null;
  }>(
    db,
    `SELECT serial_number, receipt_uri,
            (SELECT file_uri FROM documents
             WHERE asset_id = assets.id AND kind = 'receipt' AND deleted_at IS NULL LIMIT 1) AS receipt_doc_uri,
            (SELECT file_uri FROM documents
             WHERE asset_id = assets.id AND kind = 'warranty' AND deleted_at IS NULL LIMIT 1) AS warranty_doc_uri
     FROM assets WHERE id = ?`,
    [assetId]
  );
  if (!row) return;

  const status = deriveAssetStatus({
    serialNumber: row.serial_number ?? undefined,
    receiptUrl: row.receipt_uri ?? row.receipt_doc_uri ?? undefined,
    warrantyCardUrl: row.warranty_doc_uri ?? undefined,
  });
  await dbRun(db, 'UPDATE assets SET status = ?, updated_at = ? WHERE id = ?', [status, Date.now(), assetId]);
}
