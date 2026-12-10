import { router } from 'expo-router';

import { editItemParams } from '../form/editFocus';
import type { ProofEntry } from '../logic/proofDestination';

/** Opens the upload or the field for a missing piece of proof on one item. */
export function openProofEntry(assetId: string, entry: ProofEntry): void {
  if (entry.to === 'edit') {
    router.push({ pathname: '/asset/edit/[id]', params: editItemParams(assetId, entry.focus) });
    return;
  }
  router.push({ pathname: '/document/new', params: { assetId, kind: entry.kind } });
}
