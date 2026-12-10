import type { NextMove } from './nextBestMove';
import type { ProofItemKey } from './proofScore';

export type NextMoveTarget =
  | { to: 'add' }
  | { to: 'asset'; assetId: string }
  /** The exact upload or field for one missing piece of proof, so the card does not stop at the top of the item. */
  | { to: 'proof'; assetId: string; proof: ProofItemKey };

export interface NextMoveCopy {
  /** Small caps eyebrow. */
  label: string;
  title: string;
  body: string;
  /** Null when there is nothing to do. */
  action: { label: string; target: NextMoveTarget } | null;
  /** `urgent` is overdue or due within a week. Everything else stays a quiet prompt. */
  emphasis: 'urgent' | 'calm';
}

function inDays(days: number): string {
  if (days === 0) return 'today';
  return days === 1 ? 'tomorrow' : `in ${days} days`;
}

/** The words for a next best move. Pure, so the wording is tested and the card stays a thin view. */
export function describeNextMove(move: NextMove): NextMoveCopy {
  switch (move.kind) {
    case 'empty':
      return {
        label: 'GET STARTED',
        title: 'Add your first piece',
        body: 'Photograph a receipt or scan a serial number. Regista builds the passport around it.',
        action: { label: 'Add an item', target: { to: 'add' } },
        emphasis: 'calm',
      };

    case 'service': {
      const { daysUntilDue, item } = move;
      const timing =
        daysUntilDue < 0
          ? `Overdue by ${Math.abs(daysUntilDue)} ${Math.abs(daysUntilDue) === 1 ? 'day' : 'days'}.`
          : `Due ${inDays(daysUntilDue)}.`;
      return {
        label: daysUntilDue < 0 ? 'OVERDUE' : 'COMING UP',
        title: `${item.assetName}: ${item.title}`,
        body: `${timing} Mark it done from the item once it is looked after.`,
        action: { label: 'Open item', target: { to: 'asset', assetId: item.assetId } },
        emphasis: daysUntilDue <= 0 ? 'urgent' : 'calm',
      };
    }

    case 'listing':
      return {
        label: 'HAS IT SOLD?',
        title: `Has ${move.asset.name} sold yet?`,
        body: 'Yes, sold, or not yet. Not yet only moves the question to the next check-in.',
        action: { label: 'Open item', target: { to: 'asset', assetId: move.asset.id } },
        emphasis: 'calm',
      };

    case 'warranty':
      return {
        label: 'WARRANTY ENDING',
        title: `${move.asset.name}'s warranty ends ${inDays(move.daysRemaining)}`,
        body: 'Check it over now. Anything wrong is far easier to claim while it is still covered.',
        action: { label: 'Review item', target: { to: 'asset', assetId: move.asset.id } },
        emphasis: move.daysRemaining <= 7 ? 'urgent' : 'calm',
      };

    case 'proof':
      return {
        label: 'STRENGTHEN YOUR RECORD',
        title: `${move.asset.name}: ${move.step.label.toLowerCase()}`,
        body: `${move.step.hint} Its record is ${move.score} of 100 so far.`,
        action: { label: 'Open item', target: { to: 'proof', assetId: move.asset.id, proof: move.step.key } },
        emphasis: 'calm',
      };

    case 'done':
      return {
        label: 'ALL IN ORDER',
        title: 'Every item is claim-ready',
        body: 'Each piece has the proof an insurer or a buyer will ask for.',
        action: null,
        emphasis: 'calm',
      };
  }
}
