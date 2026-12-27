import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';

import { getLanguage, setLanguage } from '@/db/repositories/preferences';
import { useLiveQuery } from '@/db/useLiveQuery';
import { applyLanguagePreference, deviceLanguageTags } from '@/lib/i18n';
import {
  deviceLanguageTagsFromIntl,
  sortedLanguageOptions,
  languageOptionLabel,
  resolveLanguage,
  type LanguagePreference,
} from '@/lib/i18n/languages';

/**
 * Current language choice for Settings. The saved preference lives in app_meta so it survives restarts offline;
 * country/currency stay in their own keys and are never touched by a language change.
 */
export function useAppLanguage() {
  const db = useSQLiteContext();
  const { data } = useLiveQuery(getLanguage, ['app_meta']);
  const preference: LanguagePreference = data ?? 'auto';
  const [tags, setTags] = useState<string[]>(() => deviceLanguageTagsFromIntl());

  useEffect(() => {
    let alive = true;
    void deviceLanguageTags().then((next) => {
      if (alive) setTags(next);
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    void applyLanguagePreference(preference, tags).catch(() => undefined);
  }, [preference, tags]);

  const choose = useCallback(
    (next: LanguagePreference) => {
      void setLanguage(db, next)
        .then(() => applyLanguagePreference(next, tags))
        .catch(() => undefined);
    },
    [db, tags]
  );

  return {
    preference,
    resolved: resolveLanguage(preference, tags),
    label: languageOptionLabel(preference, tags),
    options: sortedLanguageOptions(),
    choose,
  };
}
