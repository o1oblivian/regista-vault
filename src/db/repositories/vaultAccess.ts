import type { SQLiteDatabase } from 'expo-sqlite';

import { vaultItemSql } from '@/domain/vault/vaultPrivacy';

import { dbFirst } from '../query';
import { isVaultLocked, vaultEditingId } from '../vaultSession';

/** What an id names. Everything but an item is judged by the item it belongs to. */
export type VaultSubject = 'asset' | 'document' | 'service' | 'photo';

const FROM: Record<VaultSubject, string> = {
  asset: 'assets a WHERE a.id = ?',
  document: 'documents x JOIN assets a ON a.id = x.asset_id WHERE x.id = ?',
  service: 'maintenance_records x JOIN assets a ON a.id = x.asset_id WHERE x.id = ?',
  photo: 'asset_photos x JOIN assets a ON a.id = x.asset_id WHERE x.id = ?',
};

export class VaultLockedError extends Error {
  constructor(message = 'This item is in the Luxury Vault. Open it from the Luxury tab to change it.') {
    super(message);
    this.name = 'VaultLockedError';
  }
}

/** The Luxury item this belongs to, locked or not. Null for anything outside the Luxury Vault, or that is not there. */
export async function vaultItemId(db: SQLiteDatabase, subject: VaultSubject, id: string): Promise<string | null> {
  const row = await dbFirst<{ id: string; held: number }>(db, `SELECT a.id, ${vaultItemSql('a')} AS held FROM ${FROM[subject]}`, [id]);
  return row?.held === 1 ? row.id : null;
}

/** Stops a change to a Luxury item unless it was opened from the unlocked Luxury Vault, whichever screen asked. */
export async function assertVaultEditable(db: SQLiteDatabase, subject: VaultSubject, id: string): Promise<void> {
  const item = await vaultItemId(db, subject, id);
  if (item !== null && item !== vaultEditingId()) throw new VaultLockedError();
}

/** For bringing something back from the bin, which changes nothing about it: the Vault only has to be unlocked. */
export async function assertVaultOpen(db: SQLiteDatabase, subject: VaultSubject, id: string): Promise<void> {
  if (isVaultLocked('luxury') && (await vaultItemId(db, subject, id)) !== null) {
    throw new VaultLockedError('This item is in the Luxury Vault. Unlock it, then try again.');
  }
}

/** The ids that are not in the Luxury Vault, locked or not. */
export async function outsideVaultIds(db: SQLiteDatabase, subject: VaultSubject, ids: readonly string[]): Promise<string[]> {
  const outside: string[] = [];
  for (const id of ids) {
    if ((await vaultItemId(db, subject, id)) === null) outside.push(id);
  }
  return outside;
}
