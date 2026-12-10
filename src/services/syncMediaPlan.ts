import { cloudMediaName, parsePortableUri, toPortableUri } from '@/services/backup/snapshot';

import type { SyncChanges } from './syncChanges';

export type SharedTable = 'assets' | 'documents';
export type SharedField = 'photo' | 'receipt' | 'file';

/** A file on this phone that should be copied into the household's shared folder. */
export interface SharedUpload {
  table: SharedTable;
  id: string;
  field: SharedField;
  localUri: string;
  /** Object name inside the vault-documents bucket: `<workspace>/<folder>/<file>`. */
  storagePath: string;
}

/** A file the server has and this phone may still need to fetch. */
export interface RemoteFile {
  table: SharedTable;
  id: string;
  field: SharedField;
  storagePath: string;
}

const WIRE: Record<SharedField, string> = {
  photo: 'photo_storage_path',
  receipt: 'receipt_storage_path',
  file: 'storage_path',
};

type Row = Record<string, unknown>;

/**
 * Where a local file goes in the shared bucket. Only files Regista stored itself (`gearos/photos|receipts|documents`)
 * qualify. A web address, or a file outside that folder, stays on this phone.
 */
export function storagePathFor(workspaceId: string, localUri: string): string | null {
  const parsed = parsePortableUri(toPortableUri(localUri));
  if (!parsed || workspaceId.trim() === '') return null;
  return `${workspaceId.toLowerCase()}/${parsed.folder}/${cloudMediaName(parsed.file)}`;
}

export function planUploads(
  workspaceId: string,
  rows: readonly { table: SharedTable; id: string; field: SharedField; localUri: string }[]
): SharedUpload[] {
  const planned: SharedUpload[] = [];
  for (const row of rows) {
    if (row.localUri.trim() === '') continue;
    const storagePath = storagePathFor(workspaceId, row.localUri);
    if (storagePath) planned.push({ ...row, storagePath });
  }
  return planned;
}

/** Adds the shared path to each row whose file was uploaded. Rows and the rest of the changes are copied. */
export function stampUploads(changes: SyncChanges, uploaded: readonly SharedUpload[]): SyncChanges {
  const paths = new Map(uploaded.map((file) => [`${file.table}:${file.id}:${file.field}`, file.storagePath]));
  const stamp = (table: SharedTable, rows: readonly Row[]): Row[] =>
    rows.map((row) => {
      const next: Row = { ...row };
      for (const field of ['photo', 'receipt', 'file'] as const) {
        const path = paths.get(`${table}:${String(row.id)}:${field}`);
        if (!path) continue;
        next[WIRE[field]] = path;
        // The server only stores a path when this row is newer than the copy it has. A file that was already
        // synced as a record is not newer, so the path would be ignored. One millisecond makes it newer.
        const updatedAt = Number(next.updated_at);
        if (Number.isFinite(updatedAt)) next.updated_at = updatedAt + 1;
      }
      return next;
    });
  return {
    ...changes,
    assets: {
      ...changes.assets,
      created: stamp('assets', changes.assets.created),
      updated: stamp('assets', changes.assets.updated),
    },
    documents: {
      ...changes.documents,
      created: stamp('documents', changes.documents.created),
      updated: stamp('documents', changes.documents.updated),
    },
  };
}

/** Shared files named on the rows just pulled. A row with no path is a record only. */
export function planDownloads(changes: SyncChanges): RemoteFile[] {
  const found: RemoteFile[] = [];
  const take = (table: SharedTable, rows: readonly Row[]) => {
    for (const row of rows) {
      const id = String(row.id ?? '');
      if (id === '') continue;
      for (const field of ['photo', 'receipt', 'file'] as const) {
        const path = row[WIRE[field]];
        if (typeof path === 'string' && path.includes('/')) found.push({ table, id, field, storagePath: path });
      }
    }
  };
  take('assets', [...changes.assets.created, ...changes.assets.updated]);
  take('documents', [...changes.documents.created, ...changes.documents.updated]);
  return found;
}

export function localColumn(field: SharedField): 'photo_uri' | 'receipt_uri' | 'file_uri' {
  return field === 'photo' ? 'photo_uri' : field === 'receipt' ? 'receipt_uri' : 'file_uri';
}

/** The media folder named by a shared path, or null when the path is not one this app wrote. */
export function folderOf(storagePath: string): 'photos' | 'receipts' | 'documents' | null {
  const folder = storagePath.split('/')[1];
  if (folder === 'photos' || folder === 'receipts' || folder === 'documents') return folder;
  return null;
}

export function fileNameOf(storagePath: string): string {
  return storagePath.split('/').pop() ?? storagePath;
}

/**
 * Rows from a one-time pass over everything already on this phone, added to the rows this sync was going to
 * send. A row already in `current` keeps that copy. The added rows go out as updates.
 */
export function mergeBackfill(current: SyncChanges, everything: SyncChanges): SyncChanges {
  const merge = (currentRows: { created: Row[]; updated: Row[] }, extraRows: { created: Row[]; updated: Row[] }) => {
    const seen = new Set([...currentRows.created, ...currentRows.updated].map((row) => String(row.id)));
    const more = [...extraRows.created, ...extraRows.updated].filter((row) => !seen.has(String(row.id)));
    return { created: currentRows.created, updated: [...currentRows.updated, ...more] };
  };
  return {
    assets: { ...merge(current.assets, everything.assets), deleted: current.assets.deleted },
    documents: { ...merge(current.documents, everything.documents), deleted: current.documents.deleted },
    maintenance_records: {
      ...merge(current.maintenance_records, everything.maintenance_records),
      deleted: current.maintenance_records.deleted,
    },
  };
}
