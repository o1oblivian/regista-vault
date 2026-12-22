import { useSQLiteContext } from 'expo-sqlite';
import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';

import { recordAppOpen } from '@/services/analytics/appOpens';

/** Sends the anonymous daily open ping once the database is ready, again on return, and when the web comes back online. */
export function AppOpenRunner() {
  const db = useSQLiteContext();

  useEffect(() => {
    const ping = () => {
      void recordAppOpen(db);
    };
    ping();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') ping();
    });
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.addEventListener('online', ping);
    }
    return () => {
      sub.remove();
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.removeEventListener('online', ping);
      }
    };
  }, [db]);

  return null;
}
