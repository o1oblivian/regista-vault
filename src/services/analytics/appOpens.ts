import Constants from 'expo-constants';
import * as Crypto from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';
import { Platform } from 'react-native';

import {
  getAppFirstOpenAt,
  getAppOpenDay,
  getInstallId,
  setAppFirstOpenAt,
  setAppOpenDay,
  setAppOpenPingAt,
  setAppOpenPingStatus,
  setInstallId,
} from '@/db/repositories/preferences';
import { todayIso } from '@/lib/dates';
import { getSupabase } from '@/services/supabase/client';

function platformLabel(): 'ios' | 'android' | 'web' | 'unknown' {
  if (Platform.OS === 'ios' || Platform.OS === 'android' || Platform.OS === 'web') return Platform.OS;
  return 'unknown';
}

/**
 * Writes the first-open time on this phone before any network call, then sends one anonymous open ping per
 * calendar day. The day is saved only after the ping succeeds, so a failed call is tried again on the next
 * foreground or when the device comes back online. No email, items, or photos. Failures never affect the vault.
 */
export async function recordAppOpen(db: SQLiteDatabase): Promise<void> {
  const now = new Date().toISOString();
  if (!(await getAppFirstOpenAt(db))) await setAppFirstOpenAt(db, now);

  const today = todayIso();
  if ((await getAppOpenDay(db)) === today) return;

  const supabase = getSupabase();
  if (!supabase) {
    await setAppOpenPingStatus(db, 'pending');
    return;
  }

  let installId = await getInstallId(db);
  if (!installId) {
    installId = Crypto.randomUUID();
    await setInstallId(db, installId);
  }

  await setAppOpenPingAt(db, now);
  await setAppOpenPingStatus(db, 'pending');

  const { error } = await supabase.rpc('record_app_open', {
    p_install_id: installId,
    p_platform: platformLabel(),
    p_app_version: Constants.expoConfig?.version ?? '',
  });
  if (error) {
    console.warn('[analytics] app open not recorded', error.message);
    await setAppOpenPingStatus(db, 'failed');
    return;
  }
  await setAppOpenDay(db, today);
  await setAppOpenPingStatus(db, 'sent');
}
