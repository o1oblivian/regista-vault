import { useEffect } from 'react';
import { useSQLiteContext } from 'expo-sqlite';

import { getLanguage } from '@/db/repositories/preferences';
import { applyLanguagePreference, deviceLanguageTags } from '@/lib/i18n';

/** Applies the saved language (or Auto from the device) before any screen asks for a translated string. */
export function LanguageBootstrap({ onReady }: { onReady?: () => void }) {
  const db = useSQLiteContext();
  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const preference = await getLanguage(db);
        const tags = await deviceLanguageTags();
        if (alive) await applyLanguagePreference(preference, tags);
      } catch {
        // The bundled English strings remain usable even if the preference read fails.
      } finally {
        if (alive) onReady?.();
      }
    })();
    return () => {
      alive = false;
    };
  }, [db, onReady]);
  return null;
}
