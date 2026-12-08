import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useAuth } from '@/features/auth/AuthContext';
import { todayIso } from '@/lib/dates';
import type { Asset } from '@/types/asset';

import { dismissMatch, isStale, loadDismissed, loadSavedRecalls, refreshRecalls, type SavedRecalls } from './recallStore';
import { dismissKey, matchRecalls, SOURCE_NAMES, type RecallMatch } from './recalls';

export interface RecallWatch {
  matches: RecallMatch[];
  /** The saved list has loaded (it may be empty). Matches are meaningful once true. */
  ready: boolean;
  checking: boolean;
  /** Epoch ms of the last successful check, or null if never. */
  checkedAt: number | null;
  /** A short, calm line about what could not be reached, or null when everything is fine. */
  notice: string | null;
  refresh: () => Promise<void>;
  dismiss: (match: RecallMatch) => Promise<void>;
}

/**
 * Matches the owner's items against the saved recall list straight away, then refreshes the list in the
 * background when it is more than a day old. Opening the screen never waits on the network, and a failed or
 * blocked feed leaves the saved list and its matches in place.
 *
 * `autoRefresh` false matches against what is saved without any request, for a count badge elsewhere.
 */
export function useRecallWatch(assets: readonly Asset[], autoRefresh: boolean): RecallWatch {
  const db = useSQLiteContext();
  const userId = useAuth().user?.id ?? null;
  const [saved, setSaved] = useState<SavedRecalls | null>(null);
  const [dismissed, setDismissed] = useState<Set<string>>(() => new Set());
  const [checking, setChecking] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const refresh = useCallback(async () => {
    setChecking(true);
    try {
      const outcome = await refreshRecalls(db, todayIso(), Date.now());
      if (!alive.current) return;
      setSaved(outcome.saved);
      if (outcome.kind === 'offline') {
        setNotice(
          outcome.saved.checkedAt === null
            ? 'Could not reach the recall lists. Check your connection and try again.'
            : 'Offline. Showing the last saved check.'
        );
      } else if (outcome.missing.length > 0) {
        setNotice(`${outcome.missing.map((source) => SOURCE_NAMES[source]).join(' and ')} did not respond. Its saved list is still used.`);
      } else {
        setNotice(null);
      }
    } catch {
      if (alive.current) setNotice('Could not check for recalls just now.');
    } finally {
      if (alive.current) setChecking(false);
    }
  }, [db]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const [list, hidden] = await Promise.all([loadSavedRecalls(db), loadDismissed(db)]);
        if (cancelled) return;
        setSaved(list);
        setDismissed(hidden);
        if (autoRefresh && isStale(list, Date.now())) void refresh();
      } catch {
        if (!cancelled) setSaved({ recalls: [], checkedAt: null, sources: [] });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [db, autoRefresh, refresh, userId]);

  const matches = useMemo(() => (saved ? matchRecalls(assets, saved.recalls, dismissed) : []), [assets, saved, dismissed]);

  const dismiss = useCallback(
    async (match: RecallMatch) => {
      const key = dismissKey(match.asset.id, match.recall.id);
      setDismissed((previous) => new Set(previous).add(key));
      try {
        await dismissMatch(db, key);
      } catch {
        // The row is already hidden for this session; saving it is best effort.
      }
    },
    [db]
  );

  return { matches, ready: saved !== null, checking, checkedAt: saved?.checkedAt ?? null, notice, refresh, dismiss };
}
