import { isVaultItem } from '@/domain/vault/vaultPrivacy';

import { agencyLabel, dismissKey, type RecallMatch } from './recalls';

/** One system notification about a recall, ready to hand to the notification module. */
export interface RecallAlert {
  /** Stable per item and notice, so the system replaces rather than repeats it. */
  id: string;
  title: string;
  body: string;
  /** `assetId` opens the item when tapped; without it the Recall Watch screen opens. */
  data: { type: 'recall'; assetId?: string; recallId?: string; vault?: true };
}

/** More new matches than this are announced as one summary, so a first check never floods the phone. */
export const MAX_SEPARATE_ALERTS = 3;

const SUMMARY_LIMIT = 110;

function clip(text: string, limit: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length > limit ? `${clean.slice(0, limit - 1)}…` : clean;
}

/** The `assetId:recallId` pair a match is tracked by, shared with the dismissed and acknowledged sets. */
export function pairKey(match: RecallMatch): string {
  return dismissKey(match.asset.id, match.recall.id);
}

/** The notification for one match: the item's name, the agency and a short hazard summary. A Vault item is not named. */
export function alertForMatch(match: RecallMatch): RecallAlert {
  const { asset, recall } = match;
  if (isVaultItem(asset)) {
    return {
      id: `recall:${pairKey(match)}`,
      title: 'A Vault item needs attention',
      body: 'A recall notice may match it. Unlock the Vault to review it.',
      data: { type: 'recall', assetId: asset.id, recallId: recall.id, vault: true },
    };
  }
  const what = clip(recall.hazard || recall.title, SUMMARY_LIMIT);
  return {
    id: `recall:${pairKey(match)}`,
    title: `Recall notice: ${asset.name}`,
    body: `${agencyLabel(recall)}: ${what}`,
    data: { type: 'recall', assetId: asset.id, recallId: recall.id },
  };
}

/** Notifications for matches that were never announced: one each, or a single summary when there are many. */
export function planAlerts(fresh: readonly RecallMatch[]): RecallAlert[] {
  if (fresh.length === 0) return [];
  if (fresh.length <= MAX_SEPARATE_ALERTS) return fresh.map(alertForMatch);

  const first = fresh[0];
  const items = new Map(fresh.map((match) => [match.asset.id, match.asset]));
  const named = [...items.values()].find((asset) => !isVaultItem(asset));
  const names = new Set([...items.values()].map((asset) => asset.name));
  const others = names.size - 1;
  return [
    {
      id: `recall:summary:${first ? pairKey(first) : fresh.length}`,
      title: `${fresh.length} possible recalls match your items`,
      body: `${named?.name ?? 'A Vault item'}${others > 0 ? ` and ${others} more` : ''}. Open Recall Watch to review.`,
      data: { type: 'recall' },
    },
  ];
}
