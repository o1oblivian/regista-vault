import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Alert } from 'react-native';

import { useActiveCurrency } from '@/db/hooks';
import { loadSampleItems } from '@/db/repositories/sampleItems';
import { removeSampleItems } from '@/db/seed';
import { errorMessage } from '@/lib/errorMessage';
import { haptics } from '@/lib/haptics';

/**
 * Loading and removing the sample items. Loading is one tap from the empty home screen; removing asks first, and
 * says plainly that the owner's own items are not touched.
 */
export function useSampleItems() {
  const db = useSQLiteContext();
  const currency = useActiveCurrency();
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    try {
      await loadSampleItems(db, currency);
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
          removeSampleItems(db)
            .catch((error: unknown) => Alert.alert('Could not remove the samples', errorMessage(error)))
            .finally(() => setBusy(false));
        },
      },
    ]);
  }, [db]);

  return { load, remove, busy };
}
