import { addDatabaseChangeListener, useSQLiteContext, type SQLiteDatabase } from 'expo-sqlite';
import { useEffect, useState } from 'react';

export interface LiveQueryState<T> {
  data: T | undefined;
  error: Error | null;
  isLoading: boolean;
}

const REFRESH_DEBOUNCE_MS = 30;

function toError(error: unknown): Error {
  return error instanceof Error ? error : new Error(String(error));
}

/**
 * Runs `query` and re-runs it whenever one of `tables` changes, so every screen
 * that reads the same data stays in sync without manual refresh plumbing.
 * Requires `enableChangeListener` on the `SQLiteProvider`.
 *
 * `query` must be referentially stable (module-level, or wrapped in `useCallback`).
 */
export function useLiveQuery<T>(
  query: (db: SQLiteDatabase) => Promise<T>,
  tables: readonly string[]
): LiveQueryState<T> {
  const db = useSQLiteContext();
  const [state, setState] = useState<LiveQueryState<T>>({ data: undefined, error: null, isLoading: true });
  const tablesKey = tables.join(',');

  useEffect(() => {
    const watched = tablesKey.split(',');
    let active = true;
    let latestRequest = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const load = () => {
      const request = ++latestRequest;
      query(db).then(
        (data) => {
          if (active && request === latestRequest) setState({ data, error: null, isLoading: false });
        },
        (error: unknown) => {
          if (active && request === latestRequest) {
            setState((previous) => ({ data: previous.data, error: toError(error), isLoading: false }));
          }
        }
      );
    };

    load();
    const subscription = addDatabaseChangeListener((event) => {
      if (!watched.includes(event.tableName)) return;
      clearTimeout(timer);
      timer = setTimeout(load, REFRESH_DEBOUNCE_MS);
    });

    return () => {
      active = false;
      clearTimeout(timer);
      subscription.remove();
    };
  }, [db, query, tablesKey]);

  return state;
}
