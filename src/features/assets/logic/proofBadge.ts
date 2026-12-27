import { listProofLabel } from '@/domain/assets/categories';
import type { AssetStatus } from '@/types/asset';

export type ProofBadgeTranslator = (key: string) => string;

/** The collection-row proof word, translated while keeping the hide-unverified and hide-verified rules. */
export function proofBadgeLabel(status: AssetStatus, translate: ProofBadgeTranslator, hideVerified = false): string {
  const raw = listProofLabel(status, hideVerified);
  if (raw === 'Verified') return translate('assets.verified');
  if (raw === 'Partial proof') return translate('assets.partialProof');
  if (raw === 'Unverified') return translate('assets.unverified');
  return raw;
}
