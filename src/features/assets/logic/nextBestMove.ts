import { isListingCheckDue } from '@/features/assets/resale/saleCheck';
import { daysBetweenIso, formatShortDate, parseIsoDate } from '@/lib/dates';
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
 * warranties about to end (soonest first), then one weak record: the weakest, with the dearer item
 * breaking a tie. Nothing to do is `done`, and an empty collection is `empty`.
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
    )
    .slice(0, 1);

  const moves = [...services, ...listings, ...warranties, ...proofs].slice(0, MAX_MOVES);
  return moves.length > 0 ? moves : [{ kind: 'done' }];
}

export interface UpcomingEvent {
  key: string;
  /** Overdue, Today, In 4 days, or a calendar date when it is further off. */
  when: string;
  title: string;
  critical: boolean;
  assetId: string;
}

const UPCOMING_CAP = 4;

function whenFor(days: number, date: string, window: number): { when: string; critical: boolean } {
  if (days < 0) return { when: 'Overdue', critical: true };
  if (days === 0) return { when: 'Today', critical: true };
  if (days <= window) return { when: days === 1 ? 'Tomorrow' : `In ${days} days`, critical: true };
  return { when: formatShortDate(date), critical: false };
}

/**
 * The next services, warranties and listing check-ins, soonest first, as a short vertical list.
 * A date past the urgent window still appears. Critical is the red mark: overdue, a service inside a week,
 * or a warranty inside 30 days.
 */
export function selectUpcomingEvents({ assets, maintenance, today }: Input): UpcomingEvent[] {
  const active = assets.filter((asset) => asset.listingStatus !== 'sold');
  const endOfToday = parseIsoDate(today);
  endOfToday.setHours(23, 59, 59, 999);

  const services = maintenance
    .filter((item) => item.completedDate === undefined && active.some((asset) => asset.id === item.assetId))
    .map((item) => {
      const days = daysBetweenIso(today, item.dueDate);
      const timing = whenFor(days, item.dueDate, SERVICE_WINDOW_DAYS);
      return {
        days,
        event: {
          key: `service-${item.id}`,
          when: timing.when,
          title: `${item.assetName}: ${item.title}`,
          critical: timing.critical,
          assetId: item.assetId,
        } satisfies UpcomingEvent,
      };
    });

  const warranties = active
    .map((asset) => ({ asset, days: daysBetweenIso(today, asset.warrantyEndDate) }))
    .filter(({ days }) => days >= 0)
    .map(({ asset, days }) => {
      const timing = whenFor(days, asset.warrantyEndDate, WARRANTY_WINDOW_DAYS);
      return {
        days,
        event: {
          key: `warranty-${asset.id}`,
          when: timing.when,
          title: `${asset.name} warranty`,
          critical: timing.critical,
          assetId: asset.id,
        } satisfies UpcomingEvent,
      };
    });

  const listings = active
    .filter((asset) => isListingCheckDue(asset, endOfToday.getTime()))
    .map((asset) => ({
      days: 0,
      event: {
        key: `listing-${asset.id}`,
        when: 'Check in',
        title: `${asset.name} is listed`,
        critical: false,
        assetId: asset.id,
      } satisfies UpcomingEvent,
    }));

  return [...services, ...warranties, ...listings]
    .sort((a, b) => a.days - b.days)
    .slice(0, UPCOMING_CAP)
    .map((row) => row.event);
}
