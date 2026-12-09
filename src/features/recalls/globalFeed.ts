import { isSupabaseConfigured } from '@/config/env';
import { getSupabase } from '@/services/supabase/client';

import type { GlobalFeedSource } from './recallFeeds';

const TIMEOUT_MS = 25_000;

/**
 * The worldwide recall list from the `recall-feed` Edge Function. The request carries nothing about the owner's
 * items; the function only returns public notices. Resolves null when Supabase is not set up, the function is not
 * deployed, or the network fails, and the caller then reads the agencies' own lists instead.
 */
export const fetchGlobalFeed: GlobalFeedSource = async () => {
  const supabase = isSupabaseConfigured ? getSupabase() : null;
  if (!supabase) return null;

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const answer = await Promise.race([
      supabase.functions.invoke('recall-feed'),
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), TIMEOUT_MS);
      }),
    ]);
    return answer && !answer.error ? answer.data : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
};
