import Constants from 'expo-constants';
import * as Crypto from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';
import { Platform } from 'react-native';

import { getAppOpenDay, getInstallId, setAppOpenDay, setInstallId } from '@/db/repositories/preferences';
import { todayIso } from '@/lib/dates';
import { getSupabase } from '@/services/supabase/client';

function platformLabel(): 'ios' | 'android' | 'web' | 'unknown' {
  if (Platform.OS === 'ios' || Platform.OS === 'android' || Platform.OS === 'web') return Platform.OS;
  return 'unknown';
}

/**
 * One anonymous open ping per calendar day. Stores a random install id on the phone and asks Supabase to
 * upsert it. No email, items, or photos. Failures are ignored so a missing network never affects the vault.
 */
export async function recordAppOpen(db: SQLiteDatabase): Promise<void> {
  const supabase = getSupabase();
  if (!supabase) return;

  const today = todayIso();
  if ((await getAppOpenDay(db)) === today) return;

  let installId = await getInstallId(db);
  if (!installId) {
    installId = Crypto.randomUUID();
    await setInstallId(db, installId);
  }

  const { error } = await supabase.rpc('record_app_open', {
    p_install_id: installId,
    p_platform: platformLabel(),
    p_app_version: Constants.expoConfig?.version ?? '',
  });
  if (error) {
    console.warn('[analytics] app open not recorded', error.message);
    return;
  }
  await setAppOpenDay(db, today);
}
