import { looseReceipt } from '@/features/vault/looseReceipt';
import { isWorkAttachment } from '@/lib/workRecord';
import type { Asset, DocumentKind, VaultDocument } from '@/types/asset';

import type { EditFocus } from '../form/editFocus';
import type { ProofItemKey } from './proofScore';

/** Where a missing piece of proof is added: an upload, or a field on Edit item. */
export type ProofEntry =
  /** Edit item, scrolled to and focused on the field. No focus leaves it at the top, where the photos are. */
  | { to: 'edit'; focus?: EditFocus }
  /** Add document for this item, with the type already chosen. */
  | { to: 'add-document'; kind: DocumentKind };

/** Where tapping a proof item should land. */
export type ProofDestination =
  | ProofEntry
  /** A filed document, opened in the viewer. */
  | { to: 'document'; document: VaultDocument }
  /** A receipt saved on the item itself, which has no document row to open. */
  | { to: 'receipt-file'; document: VaultDocument };

const hasFile = (document: VaultDocument) => document.fileUri.trim() !== '' && !isWorkAttachment(document);

/** The kinds that count as the manual or policy line, in the order they are preferred. */
const EXTRA_KINDS: readonly DocumentKind[] = ['manual', 'insurance', 'other'];

/** Where to add one piece of proof that is not on file yet. Needs nothing but the kind of proof. */
export function entryForProof(key: ProofItemKey): ProofEntry {
  switch (key) {
    case 'receipt':
      return { to: 'add-document', kind: 'receipt' };
    case 'warranty':
      return { to: 'add-document', kind: 'warranty' };
    case 'extras':
      return { to: 'add-document', kind: 'manual' };
    case 'serial':
      return { to: 'edit', focus: 'serialNumber' };
    case 'provider':
      return { to: 'edit', focus: 'warrantyProvider' };
    case 'photo':
      return { to: 'edit' };
  }
}

/**
 * The exact place to view, replace or add each piece of proof. A piece that is on file opens its document; one that is
 * missing (or recorded without a file) opens Add document with its type chosen. The serial number, the warranty
 * provider and the photo live on Edit item, so they open it, on the field where there is one, filled or not.
 */
export function resolveProofDestination(key: ProofItemKey, asset: Asset, documents: readonly VaultDocument[]): ProofDestination {
  const filed = (...kinds: readonly DocumentKind[]) =>
    kinds.flatMap((kind) => documents.filter((document) => document.kind === kind && hasFile(document)))[0];

  switch (key) {
    case 'receipt': {
      const receipt = filed('receipt');
      if (receipt) return { to: 'document', document: receipt };
      const onItem = looseReceipt(asset, documents);
      return onItem ? { to: 'receipt-file', document: onItem } : entryForProof(key);
    }
    case 'warranty': {
      const card = filed('warranty');
      return card ? { to: 'document', document: card } : entryForProof(key);
    }
    case 'extras': {
      const extra = filed(...EXTRA_KINDS);
      return extra ? { to: 'document', document: extra } : entryForProof(key);
    }
    case 'serial':
    case 'provider':
    case 'photo':
      return entryForProof(key);
  }
}
