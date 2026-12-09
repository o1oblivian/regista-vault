import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useLiveQuery } from '@/db/useLiveQuery';
import { todayIso } from '@/lib/dates';
import type { Asset } from '@/types/asset';

import { fetchGlobalFeed } from './globalFeed';
import { pairKey } from './recallAlerts';
import {
  acknowledgeMatches,
  dismissMatch,
  isStale,
  loadRecallRaw,
  parseKeySet,
  parseSaved,
  refreshRecalls,
} from './recallStore';
import { dismissKey, matchRecalls, SOURCE_NAMES, type RecallMatch, type RecallSource } from './recalls';

export interface RecallWatch {
  /** Every match the owner has not dismissed. */
  matches: RecallMatch[];
  /** The matches not yet acknowledged. These drive the alert banners. */
  alerts: RecallMatch[];
  /** Pair keys (`assetId:recallId`) already acknowledged. */
  acknowledged: ReadonlySet<string>;
  /** The saved list has loaded (it may be empty). Matches are meaningful once true. */
  ready: boolean;
  checking: boolean;
  /** Epoch ms of the last successful check, or null if never. */
  checkedAt: number | null;
  /** A short, calm line about what could not be reached, or null when everything is fine. */
  notice: string | null;
  refresh: () => Promise<void>;
  /** "Not my item": hides the pair for good. */
  dismiss: (match: RecallMatch) => Promise<void>;
  /** "Got it": takes the pair off the alert banners. It stays on the Recall Watch screen. */
  acknowledge: (matches: readonly RecallMatch[]) => Promise<void>;
}

function noticeFor(missing: readonly RecallSource[]): string {
  if (missing.length <= 2) return `${missing.map((source) => SOURCE_NAMES[source]).join(' and ')} did not respond. Saved notices are still used.`;
  return `${missing.length} agencies did not respond. Saved notices are still used.`;
}

/**
 * Matches the owner's items against the saved recall list straight away. The stored list, the dismissed pairs and the
 * acknowledged pairs are a live view, so a check made anywhere (the foreground monitor, a background run, another
 * screen) or a tap on "Got it" updates every banner at once. Opening a screen never waits on the network.
 *
 * `autoRefresh` true also refreshes the list when it is more than a day old, for the Recall Watch screen. False
 * matches against what is saved without any request, for banners and count badges.
 */
export function useRecallWatch(assets: readonly Asset[], autoRefresh: boolean): RecallWatch {
  const db = useSQLiteContext();
  const { data: raw } = useLiveQuery(loadRecallRaw, ['app_meta']);
  const [checking, setChecking] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const loaded = raw !== undefined;
  const listText = raw?.list ?? null;
  const dismissedText = raw?.dismissed ?? null;
  const acknowledgedText = raw?.acknowledged ?? null;
  // Parsed from the stored text, so a reload that changes nothing keeps the same objects and re-matches nothing.
  const saved = useMemo(() => (loaded ? parseSaved(listText) : null), [loaded, listText]);
  const dismissed = useMemo(() => parseKeySet(dismissedText), [dismissedText]);
  const acknowledged = useMemo(() => parseKeySet(acknowledgedText), [acknowledgedText]);

  const refresh = useCallback(async () => {
    setChecking(true);
    try {
      const outcome = await refreshRecalls(db, todayIso(), Date.now(), undefined, fetchGlobalFeed);
      if (!alive.current) return;
      if (outcome.kind === 'offline') {
        setNotice(
          outcome.saved.checkedAt === null
            ? 'Could not reach the recall lists. Check your connection and try again.'
            : 'Offline. Showing the last saved check.'
        );
      } else {
        setNotice(outcome.missing.length > 0 ? noticeFor(outcome.missing) : null);
      }
    } catch {
      if (alive.current) setNotice('Could not check for recalls just now.');
    } finally {
      if (alive.current) setChecking(false);
    }
  }, [db]);

  const checkedOnce = useRef(false);
  useEffect(() => {
    if (!autoRefresh || saved === null) return;
    // Deferred a tick so the check never starts inside the effect itself, and a StrictMode re-run cannot skip it.
    const timer = setTimeout(() => {
      if (checkedOnce.current) return;
      checkedOnce.current = true;
      if (isStale(saved, Date.now())) void refresh();
    }, 0);
    return () => clearTimeout(timer);
  }, [autoRefresh, saved, refresh]);

  const matches = useMemo(() => (saved ? matchRecalls(assets, saved.recalls, dismissed) : []), [assets, saved, dismissed]);
  const alerts = useMemo(() => matches.filter((match) => !acknowledged.has(pairKey(match))), [matches, acknowledged]);

  const dismiss = useCallback(
    async (match: RecallMatch) => {
      try {
        await dismissMatch(db, dismissKey(match.asset.id, match.recall.id));
      } catch {
        // Saving is best effort; the next load shows the pair again.
      }
    },
    [db]
  );

  const acknowledge = useCallback(
    async (list: readonly RecallMatch[]) => {
      try {
        await acknowledgeMatches(db, list.map(pairKey));
      } catch {
        // Saving is best effort; the banner returns on the next load.
      }
    },
    [db]
  );

  return {
    matches,
    alerts,
    acknowledged,
    ready: saved !== null,
    checking,
    checkedAt: saved?.checkedAt ?? null,
    notice,
    refresh,
    dismiss,
    acknowledge,
  };
}
