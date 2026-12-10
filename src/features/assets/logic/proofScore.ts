import { isWorkAttachment } from '@/lib/workRecord';
import type { Asset, VaultDocument } from '@/types/asset';

export type ProofItemKey = 'receipt' | 'serial' | 'warranty' | 'photo' | 'provider' | 'extras';

export type ProofTier = 'thin' | 'building' | 'strong' | 'claim-ready';

export interface ProofItem {
  key: ProofItemKey;
  label: string;
  /** What to do when it is missing: one short imperative sentence. */
  hint: string;
  points: number;
  isDone: boolean;
}

export interface ProofScore {
  /** 0 to 100. */
  score: number;
  tier: ProofTier;
  items: ProofItem[];
  /** The missing item worth the most points: the single best thing to do next. Null at 100. */
  next: ProofItem | null;
}

/** The weights add up to 100. Receipt, serial and warranty card are what insurers and buyers ask for first. */
const WEIGHTS: Record<ProofItemKey, number> = {
  receipt: 30,
  serial: 25,
  warranty: 25,
  photo: 10,
  provider: 5,
  extras: 5,
};

export const PROOF_TIER_LABELS: Record<ProofTier, string> = {
  thin: 'Thin record',
  building: 'Building',
  strong: 'Strong record',
  'claim-ready': 'Claim-ready',
};

/**
 * True only when an item that was being watched just became claim-ready. `previous` is undefined on the
 * first look at an item, so opening one that is already complete never celebrates.
 */
export function didReachClaimReady(previous: ProofTier | undefined, next: ProofTier): boolean {
  return previous !== undefined && previous !== 'claim-ready' && next === 'claim-ready';
}

export function proofTierFor(score: number): ProofTier {
  if (score >= 90) return 'claim-ready';
  if (score >= 70) return 'strong';
  if (score >= 40) return 'building';
  return 'thin';
}

/**
 * How completely this item's ownership is documented, with the checklist behind the number. Unlike the
 * three-level proof status it is granular, so every new document visibly moves it, and `next` tells the
 * owner exactly which piece to add first.
 */
export function computeProofScore(asset: Asset, documents: readonly VaultDocument[]): ProofScore {
  // A repair receipt or calibration certificate is filed with the item but is not one of its proof documents.
  const hasKind = (...kinds: VaultDocument['kind'][]) =>
    documents.some((document) => kinds.includes(document.kind) && !isWorkAttachment(document));

  const items: ProofItem[] = [
    {
      key: 'receipt',
      label: 'Proof of purchase',
      hint: 'Scan the receipt or invoice.',
      points: WEIGHTS.receipt,
      isDone: Boolean(asset.receiptUrl) || hasKind('receipt'),
    },
    {
      key: 'serial',
      label: 'Serial number',
      hint: 'Record the serial number.',
      points: WEIGHTS.serial,
      isDone: Boolean(asset.serialNumber),
    },
    {
      key: 'warranty',
      label: 'Warranty card',
      hint: 'Photograph the warranty card.',
      points: WEIGHTS.warranty,
      isDone: hasKind('warranty'),
    },
    {
      key: 'photo',
      label: 'Photo of the item',
      hint: 'Add a clear photo.',
      points: WEIGHTS.photo,
      isDone: Boolean(asset.photoUrl),
    },
    {
      key: 'provider',
      label: 'Warranty provider',
      hint: 'Note who provides the warranty.',
      points: WEIGHTS.provider,
      isDone: Boolean(asset.warrantyProvider),
    },
    {
      key: 'extras',
      label: 'Manual or policy',
      hint: 'Attach the manual or insurance policy.',
      points: WEIGHTS.extras,
      isDone: hasKind('manual', 'insurance', 'other'),
    },
  ];

  const score = items.reduce((sum, item) => sum + (item.isDone ? item.points : 0), 0);
  const next = items.filter((item) => !item.isDone).sort((a, b) => b.points - a.points)[0] ?? null;

  return { score, tier: proofTierFor(score), items, next };
}
