import { useSQLiteContext } from 'expo-sqlite';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { recordAppOpen } from '@/services/analytics/appOpens';

/** Sends the anonymous daily open ping once the database is ready, and again when returning to the app. */
export function AppOpenRunner() {
  const db = useSQLiteContext();

  useEffect(() => {
    void recordAppOpen(db);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void recordAppOpen(db);
    });
    return () => sub.remove();
  }, [db]);

  return null;
}
