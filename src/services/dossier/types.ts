import type { VaultDocument } from '@/types/asset';

export interface DossierResult {
  /** `file://` URI of the generated PDF in the app's cache directory. */
  uri: string;
  /** Full SHA-256 verification hash, upper-case hex. */
  verificationHash: string;
  /** Short reference printed in the header, for example `GOS-3F9A21C07B`. */
  dossierId: string;
  /** The deep link encoded in the QR code printed on the dossier. */
  verifyUrl: string;
  /** Epoch milliseconds the dossier was generated. */
  issuedAt: number;
}

/** A Vault file listed in the dossier's provenance matrix. */
export interface Attachment {
  kind: VaultDocument['kind'];
  title: string;
  fileUri: string;
  filedOn: string;
  /** SHA-256 of the stored file's bytes, or null when the file could not be read. */
  fingerprint: string | null;
}
