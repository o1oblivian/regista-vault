import { formatBytes } from '@/lib/format';
import type { VaultDocument } from '@/types/asset';

export interface DocumentSummary {
  total: number;
  receipts: number;
  warranties: number;
  bytes: number;
}

export function summarizeDocuments(documents: readonly VaultDocument[]): DocumentSummary {
  return {
    total: documents.length,
    receipts: documents.filter((document) => document.kind === 'receipt').length,
    warranties: documents.filter((document) => document.kind === 'warranty').length,
    bytes: documents.reduce((sum, document) => sum + (document.sizeBytes ?? 0), 0),
  };
}

/** The Vault hero's headline and caption. `lockOn` is whether the biometric lock is protecting the tab. */
export function describeVaultPanel(summary: DocumentSummary, lockOn: boolean): { headline: string; caption: string } {
  const headline =
    summary.total === 0
      ? 'Nothing stored yet'
      : `${summary.total} ${summary.total === 1 ? 'document' : 'documents'} kept safe`;
  const caption = lockOn
    ? 'Stored on this device and locked with your fingerprint or face.'
    : 'Stored on this device. The lock is off; turn it on in Settings.';
  return { headline, caption };
}

/** Size as shown in the strip: a dash when nothing is stored, so an empty Vault does not claim "0 B". */
export function formatVaultSize(summary: DocumentSummary): string {
  return summary.bytes > 0 ? formatBytes(summary.bytes) : '—';
}
