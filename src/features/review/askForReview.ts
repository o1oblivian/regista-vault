import type { SQLiteDatabase } from 'expo-sqlite';

import { getReviewAsked, setReviewAsked } from '@/db/repositories/preferences';
import { requestStoreReview } from '@/services/review/storeReview';

import { shouldAskForReview, type ReviewMoment } from './reviewPrompt';

/** How long after the moment the box waits, so a share sheet or alert that just closed is gone first. */
export const REVIEW_DELAY_MS = 1500;

/**
 * Asks for a store rating if this moment qualifies and the owner has never been asked. It is marked as asked before
 * the request goes out, so a failure can never turn into a second prompt. It never throws: a rating box is not worth
 * interrupting anything for.
 */
export async function askForReview(db: SQLiteDatabase, moment: ReviewMoment, itemsWithProof?: number): Promise<void> {
  try {
    if (!shouldAskForReview({ alreadyAsked: await getReviewAsked(db), moment, itemsWithProof })) return;
    await setReviewAsked(db);
    await requestStoreReview();
  } catch (error) {
    console.warn('[review] skipped', error);
  }
}

/** After a successful export: the same ask, once the share sheet has had time to close. */
export function askForReviewAfterExport(db: SQLiteDatabase): void {
  setTimeout(() => void askForReview(db, 'export'), REVIEW_DELAY_MS);
}

/** After a successful record-pack / dossier share. Same once-ever gate as export. */
export function askForReviewAfterDossier(db: SQLiteDatabase): void {
  setTimeout(() => void askForReview(db, 'dossier'), REVIEW_DELAY_MS);
}
