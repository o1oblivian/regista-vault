import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';
import { Alert } from 'react-native';

import { useActiveCurrency } from '@/db/hooks';
import { dismissSamples, loadSampleItems, upgradeSampleItems } from '@/db/repositories/sampleItems';
import { errorMessage } from '@/lib/errorMessage';
import { haptics } from '@/lib/haptics';

/**
 * Loading and removing the sample items. Loading is one tap from the empty home screen. Removing asks first,
 * then deletes them and records that they must not come back after a reload or a sync.
 */
export function useSampleItems() {
  const db = useSQLiteContext();
  const currency = useActiveCurrency();
  const [busy, setBusy] = useState(false);

  // Replace an older sample set, and drop samples that were dismissed or left beside a real item.
  useEffect(() => {
    upgradeSampleItems(db).catch((error: unknown) => console.warn('[samples] could not refresh samples', errorMessage(error)));
  }, [db]);

  const load = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    try {
      await loadSampleItems(db, currency, undefined, { userAsked: true });
      haptics.success();
    } catch (error) {
      Alert.alert('Could not load the samples', errorMessage(error));
    } finally {
      setBusy(false);
    }
  }, [busy, currency, db]);

  const remove = useCallback(() => {
    Alert.alert('Remove the sample items?', 'Only the samples go. Everything you added yourself stays.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove samples',
        style: 'destructive',
        onPress: () => {
          setBusy(true);
          dismissSamples(db)
            .catch((error: unknown) => Alert.alert('Could not remove the samples', errorMessage(error)))
            .finally(() => setBusy(false));
        },
      },
    ]);
  }, [db]);

  return { load, remove, busy };
}
