import type { SQLiteDatabase } from 'expo-sqlite';

import { dbFirst, dbRun } from '../query';

export interface IssuedDossier {
  /** Short reference printed on the dossier, for example `GOS-3F9A21C07B`. */
  id: string;
  assetId: string;
  assetName: string;
  /** Full SHA-256 verification hash, upper-case hex. */
  verificationHash: string;
  /** Epoch milliseconds. */
  issuedAt: number;
}

interface DossierRow {
  id: string;
  asset_id: string;
  asset_name: string;
  verification_hash: string;
  issued_at: number;
}

/** Records that this device issued a dossier, so its QR code can be confirmed later. Re-issuing the same id is a no-op. */
export async function recordIssuedDossier(db: SQLiteDatabase, dossier: IssuedDossier): Promise<void> {
  await dbRun(
    db,
    `INSERT OR IGNORE INTO dossiers (id, asset_id, asset_name, verification_hash, issued_at)
     VALUES (?, ?, ?, ?, ?)`,
    [dossier.id, dossier.assetId, dossier.assetName, dossier.verificationHash, dossier.issuedAt]
  );
}

export async function getIssuedDossier(db: SQLiteDatabase, id: string): Promise<IssuedDossier | null> {
  const row = await dbFirst<DossierRow>(db, 'SELECT * FROM dossiers WHERE id = ?', [id]);
  return row
    ? {
        id: row.id,
        assetId: row.asset_id,
        assetName: row.asset_name,
        verificationHash: row.verification_hash,
        issuedAt: row.issued_at,
      }
    : null;
}
