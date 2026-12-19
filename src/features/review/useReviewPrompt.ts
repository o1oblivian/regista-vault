import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useMemo } from 'react';

import { useReviewAsked } from '@/db/hooks';
import type { Asset } from '@/types/asset';

import { askForReview, REVIEW_DELAY_MS } from './askForReview';
import { countOwnItems, shouldAskForReview } from './reviewPrompt';

/**
 * Asks for a store rating once the third own item is on the phone. It waits until this screen is in front, so the
 * box never opens over the form that just saved the item, and gives up if the owner moves on first.
 */
export function useReviewPrompt(assets: readonly Asset[]): void {
  const db = useSQLiteContext();
  const { data: asked } = useReviewAsked();
  const itemCount = useMemo(() => countOwnItems(assets), [assets]);
  const due = asked === false && shouldAskForReview({ alreadyAsked: false, moment: 'item', itemsWithProof: itemCount });

  useFocusEffect(
    useCallback(() => {
      if (!due) return undefined;
      const timer = setTimeout(() => void askForReview(db, 'item', itemCount), REVIEW_DELAY_MS);
      return () => clearTimeout(timer);
    }, [db, due, itemCount])
  );
}
