import { isListingCheckDue } from '@/features/assets/resale/saleCheck';
import { daysBetweenIso, parseIsoDate } from '@/lib/dates';
import type { Asset, MaintenanceItem, VaultDocument } from '@/types/asset';

import { computeProofScore, type ProofItem } from './proofScore';

/** Warranties ending inside this window outrank housekeeping. */
export const WARRANTY_WINDOW_DAYS = 30;
/** Items scoring at or above this are claim-ready; nothing is suggested for them. */
const CLAIM_READY_SCORE = 90;
/** A service that is due within this many days counts as urgent too. */
const SERVICE_WINDOW_DAYS = 7;

export type NextMove =
  | { kind: 'empty' }
  | { kind: 'service'; item: MaintenanceItem; daysUntilDue: number }
  | { kind: 'listing'; asset: Asset }
  | { kind: 'warranty'; asset: Asset; daysRemaining: number }
  | { kind: 'proof'; asset: Asset; step: ProofItem; score: number }
  | { kind: 'done' };

interface Input {
  assets: readonly Asset[];
  maintenance: readonly MaintenanceItem[];
  documents: readonly VaultDocument[];
  /** `YYYY-MM-DD`. Passed in so the choice is reproducible. */
  today: string;
}

/** The most moves offered at once. Past this the strip stops being a shortlist. */
export const MAX_MOVES = 6;

/**
 * What is worth doing right now, best first: services that are overdue or about to be (soonest first), then
 * warranties about to end (soonest first), then each weak record's best missing document (weakest first, the
 * dearer item breaking ties). Nothing to do is `done`, and an empty collection is `empty`.
 */
export function selectNextMoves({ assets, maintenance, documents, today }: Input): NextMove[] {
  if (assets.length === 0) return [{ kind: 'empty' }];
  const active = assets.filter((asset) => asset.listingStatus !== 'sold');
  if (active.length === 0) return [{ kind: 'done' }];
  const endOfToday = parseIsoDate(today);
  endOfToday.setHours(23, 59, 59, 999);

  const services = maintenance
    .filter((item) => active.some((asset) => asset.id === item.assetId))
    .filter((item) => item.completedDate === undefined)
    .map((item) => ({ item, daysUntilDue: daysBetweenIso(today, item.dueDate) }))
    .filter(({ daysUntilDue }) => daysUntilDue <= SERVICE_WINDOW_DAYS)
    .sort((a, b) => a.daysUntilDue - b.daysUntilDue)
    .map((service): NextMove => ({ kind: 'service', ...service }));

  const listings = active
    .filter((asset) => isListingCheckDue(asset, endOfToday.getTime()))
    .map((asset): NextMove => ({ kind: 'listing', asset }));

  const warranties = active
    .map((asset) => ({ asset, daysRemaining: daysBetweenIso(today, asset.warrantyEndDate) }))
    .filter(({ daysRemaining }) => daysRemaining >= 0 && daysRemaining <= WARRANTY_WINDOW_DAYS)
    .sort((a, b) => a.daysRemaining - b.daysRemaining)
    .map((expiring): NextMove => ({ kind: 'warranty', ...expiring }));

  const documentsByAsset = new Map<string, VaultDocument[]>();
  for (const document of documents) {
    if (!document.assetId) continue;
    documentsByAsset.set(document.assetId, [...(documentsByAsset.get(document.assetId) ?? []), document]);
  }

  const proofs = active
    .map((asset) => ({ asset, proof: computeProofScore(asset, documentsByAsset.get(asset.id) ?? []) }))
    .filter(({ proof }) => proof.score < CLAIM_READY_SCORE && proof.next !== null)
    .sort((a, b) => a.proof.score - b.proof.score || b.asset.purchasePrice - a.asset.purchasePrice)
    .flatMap(({ asset, proof }): NextMove[] =>
      proof.next ? [{ kind: 'proof', asset, step: proof.next, score: proof.score }] : []
    );

  const moves = [...services, ...listings, ...warranties, ...proofs].slice(0, MAX_MOVES);
  return moves.length > 0 ? moves : [{ kind: 'done' }];
}
